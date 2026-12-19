-- =====================================================================
-- Phase 4: Stock that moves with the orders board, blind counts and a low-stock list.
--
-- Stock is tracked per product once someone counts it. From then on:
--   * an order leaving "to confirm / to pack" (shipped, or straight to delivered/returned by an upload) takes its items out;
--   * a return marked "OK, can sell again" puts them back; a cancelled order that had left puts them back;
--   * counts, deliveries from the supplier and adjustments (damaged, lost, freebies) are recorded by staff.
-- Every change is a row in stock_moves, so the number on hand can always be explained.
-- Nobody edits the number directly: only these functions and triggers may change it.
-- Safe to run more than once.
-- =====================================================================

alter table public.products
  add column if not exists stock_tracked boolean not null default false,
  add column if not exists stock_on_hand integer not null default 0,
  add column if not exists low_stock_at  integer not null default 5 check (low_stock_at >= 0);

-- Products are read through a column list (costs are hidden), so the new columns need their own grant.
grant select (stock_tracked, stock_on_hand, low_stock_at) on public.products to authenticated;

create table if not exists public.stock_moves (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  product_id  uuid not null,
  change      integer not null,
  on_hand     integer not null, -- the number after this move
  reason      text not null check (reason in ('count', 'received', 'adjust', 'shipped', 'returned', 'cancelled')),
  order_id    uuid references public.orders (id) on delete set null,
  note        text check (char_length(note) <= 200),
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  foreign key (product_id, business_id) references public.products (id, business_id) on delete cascade
);
create index if not exists stock_moves_business_idx on public.stock_moves (business_id, created_at desc);
create index if not exists stock_moves_product_idx on public.stock_moves (product_id, created_at desc);
-- One "shipped", one "returned" and one "cancelled" move per order and product: never counted twice.
create unique index if not exists stock_moves_order_once on public.stock_moves (order_id, product_id, reason)
  where order_id is not null;

alter table public.stock_moves enable row level security;
drop policy if exists stock_moves_select on public.stock_moves;
create policy stock_moves_select on public.stock_moves for select to authenticated using (public.is_member(business_id));
revoke insert, update, delete on public.stock_moves from authenticated, anon;

-- People may not type a stock number or switch tracking on by hand; the functions below do it.
-- (Not security definer on purpose: inside those functions current_user is the owner, not "authenticated".)
create or replace function public.guard_stock()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      if new.stock_on_hand <> 0 or new.stock_tracked then
        raise exception 'stock is set by counting it on the Stock page';
      end if;
    elsif new.stock_on_hand is distinct from old.stock_on_hand or new.stock_tracked is distinct from old.stock_tracked then
      raise exception 'stock is set by counting it on the Stock page';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists products_guard_stock on public.products;
create trigger products_guard_stock before insert or update of stock_on_hand, stock_tracked on public.products
  for each row execute function public.guard_stock();

-- One move: change the number and log it. Internal; not callable by people.
create or replace function public.stock_apply(p_business_id uuid, p_product_id uuid, p_change integer, p_reason text,
                                              p_order_id uuid default null, p_note text default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_after integer;
begin
  if p_order_id is not null and exists (
    select 1 from public.stock_moves where order_id = p_order_id and product_id = p_product_id and reason = p_reason
  ) then
    return null; -- already done for this order
  end if;
  update public.products set stock_on_hand = stock_on_hand + p_change
  where id = p_product_id and business_id = p_business_id
  returning stock_on_hand into v_after;
  insert into public.stock_moves (business_id, product_id, change, on_hand, reason, order_id, note)
  values (p_business_id, p_product_id, p_change, v_after, p_reason, p_order_id, left(nullif(trim(p_note), ''), 200));
  return v_after;
end;
$$;
revoke all on function public.stock_apply(uuid, uuid, integer, text, uuid, text) from public, anon, authenticated;

-- Orders move stock: leaving the packing table takes items out; a good return or a cancel after leaving puts them back.
create or replace function public.orders_move_stock()
returns trigger language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in
    select i.product_id, sum(i.quantity)::integer as qty
    from public.order_items i
    join public.products p on p.id = i.product_id and p.business_id = i.business_id and p.stock_tracked
    where i.order_id = new.id and i.product_id is not null
    group by i.product_id
  loop
    -- Left the packing table (shipped, or an upload says delivered or returned).
    if old.status in ('pending', 'confirmed') and new.status not in ('pending', 'confirmed', 'cancelled') then
      perform public.stock_apply(new.business_id, r.product_id, -r.qty, 'shipped', new.id);
    end if;
    -- Came back in good condition.
    if new.return_condition = 'resellable' and old.return_condition is distinct from 'resellable'
       and exists (select 1 from public.stock_moves m where m.order_id = new.id and m.product_id = r.product_id and m.reason = 'shipped') then
      perform public.stock_apply(new.business_id, r.product_id, r.qty, 'returned', new.id);
    end if;
    -- Cancelled after it had left (and not already put back by a return).
    if new.status = 'cancelled' and old.status <> 'cancelled'
       and exists (select 1 from public.stock_moves m where m.order_id = new.id and m.product_id = r.product_id and m.reason = 'shipped')
       and not exists (select 1 from public.stock_moves m where m.order_id = new.id and m.product_id = r.product_id and m.reason = 'returned') then
      perform public.stock_apply(new.business_id, r.product_id, r.qty, 'cancelled', new.id);
    end if;
  end loop;
  return null;
end;
$$;
drop trigger if exists orders_move_stock on public.orders;
create trigger orders_move_stock after update of status, return_condition on public.orders
  for each row execute function public.orders_move_stock();

-- What people do on the Stock page.
--   count:    "I counted N" (blind: the page does not show the expected number first). Starts tracking.
--   received: N arrived from the supplier.
--   adjust:   N in or out for another reason (damaged, lost, freebie); a note is required.
-- Returns what changed, so the page can say "2 missing" after a count.
create or replace function public.record_stock(p_business_id uuid, p_product_id uuid, p_kind text, p_qty integer,
                                               p_note text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_before integer;
  v_tracked boolean;
  v_change integer;
  v_after integer;
begin
  if not public.has_role(p_business_id, '{owner,admin,staff}') then
    raise exception 'your role cannot change stock';
  end if;
  select stock_on_hand, stock_tracked into v_before, v_tracked from public.products
  where id = p_product_id and business_id = p_business_id for update;
  if not found then raise exception 'product not found'; end if;
  if p_qty is null or abs(p_qty) > 1000000 then raise exception 'type a number'; end if;

  if p_kind = 'count' then
    if p_qty < 0 then raise exception 'a count cannot be below 0'; end if;
    if not v_tracked then
      update public.products set stock_tracked = true where id = p_product_id;
      v_before := 0;
    end if;
    v_change := p_qty - v_before;
  elsif p_kind = 'received' then
    if not v_tracked then raise exception 'count this product first'; end if;
    if p_qty <= 0 then raise exception 'type how many arrived'; end if;
    v_change := p_qty;
  elsif p_kind = 'adjust' then
    if not v_tracked then raise exception 'count this product first'; end if;
    if p_qty = 0 then raise exception 'type how many'; end if;
    if nullif(trim(p_note), '') is null then raise exception 'say why (damaged, lost, freebie)'; end if;
    v_change := p_qty;
  else
    raise exception 'unknown kind';
  end if;

  v_after := public.stock_apply(p_business_id, p_product_id, v_change, p_kind, null, p_note);
  return jsonb_build_object('before', v_before, 'change', v_change, 'after', v_after, 'first_count', not v_tracked);
end;
$$;
revoke all on function public.record_stock(uuid, uuid, text, integer, text) from public, anon;
grant execute on function public.record_stock(uuid, uuid, text, integer, text) to authenticated;
