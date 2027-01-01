-- =====================================================================
-- Restock Forecast: the counts behind "when does this run out, and how many should I order?"
--   * two settings per product: how long the supplier takes, and how many days new stock should last;
--   * restock_numbers(): the counts per product (the math itself is in web/src/lib/restock.ts);
--   * restock_snapshots: those counts saved once a day, so forecasts can later be checked against what happened.
-- Adds only: nothing that exists is changed or deleted. Safe to run more than once.
-- =====================================================================

alter table public.products
  add column if not exists supplier_days integer check (supplier_days between 0 and 365),        -- null = not answered yet
  add column if not exists restock_keep_days integer not null default 30 check (restock_keep_days between 1 and 365);

-- Products are read through a column list (costs are hidden), so the new columns need their own grant.
grant select (supplier_days, restock_keep_days) on public.products to authenticated;

-- One row per active, counted product. Runs with the caller's own rights, so row security decides what they see.
-- The window is 30 full days ending yesterday (Manila dates). Days count from the product's first sale in it.
-- reserved: pieces in orders of the last 15 days that are not shipped yet (older ones are usually forgotten orders).
create or replace function public.restock_numbers(p_business_id uuid)
returns table (
  product_id uuid, name text, sku text, on_hand integer, reserved bigint, sold bigint, back bigint, days integer,
  supplier_days integer, keep_days integer
)
language sql stable security invoker set search_path = '' as $$
  with t as (select (now() at time zone 'Asia/Manila')::date as today),
  s as (
    select i.product_id,
           sum(i.quantity) filter (where o.order_date between t.today - 30 and t.today - 1) as sold,
           sum(i.quantity) filter (where o.order_date between t.today - 30 and t.today - 1 and o.return_condition = 'resellable') as back,
           t.today - min(o.order_date) filter (where o.order_date < t.today) as days,
           sum(i.quantity) filter (where o.status in ('pending', 'confirmed') and o.order_date >= t.today - 15) as reserved
    from t
    join public.orders o on o.business_id = p_business_id and o.status <> 'cancelled' and o.order_date >= t.today - 30
    join public.order_items i on i.order_id = o.id and i.business_id = p_business_id and i.product_id is not null
    group by i.product_id, t.today
  )
  select p.id, p.name, p.sku, p.stock_on_hand, coalesce(s.reserved, 0)::bigint, coalesce(s.sold, 0)::bigint, coalesce(s.back, 0)::bigint,
         coalesce(s.days, 0)::integer, p.supplier_days, p.restock_keep_days
  from public.products p
  left join s on s.product_id = p.id
  where p.business_id = p_business_id and p.is_active and p.stock_tracked
  order by p.name, p.id;
$$;
revoke all on function public.restock_numbers(uuid) from public, anon;
grant execute on function public.restock_numbers(uuid) to authenticated;

-- The same counts, once a day. Written only by the job below; people cannot read or change it.
create table if not exists public.restock_snapshots (
  business_id   uuid not null references public.businesses (id) on delete cascade,
  product_id    uuid not null,
  made_on       date not null,
  on_hand       integer not null,
  reserved      bigint not null,
  sold          bigint not null,
  back          bigint not null,
  days          integer not null,
  supplier_days integer,
  keep_days     integer not null,
  created_at    timestamptz not null default now(),
  primary key (product_id, made_on),
  foreign key (product_id, business_id) references public.products (id, business_id) on delete cascade
);
create index if not exists restock_snapshots_business_idx on public.restock_snapshots (business_id, made_on);
alter table public.restock_snapshots enable row level security;
revoke all on public.restock_snapshots from public, anon, authenticated;
grant select on public.restock_snapshots to service_role;

/** Saves today's counts for every shop with counted stock. Running it twice on one day saves once. Returns the rows saved. */
create or replace function public.save_restock_snapshots() returns integer language plpgsql security definer set search_path = '' as $$
declare v_saved integer;
begin
  insert into public.restock_snapshots (business_id, product_id, made_on, on_hand, reserved, sold, back, days, supplier_days, keep_days)
  select b.business_id, n.product_id, (now() at time zone 'Asia/Manila')::date, n.on_hand, n.reserved, n.sold, n.back, n.days, n.supplier_days, n.keep_days
  from (select distinct business_id from public.products where is_active and stock_tracked) b
  cross join lateral public.restock_numbers(b.business_id) n
  on conflict (product_id, made_on) do nothing;
  get diagnostics v_saved = row_count;
  return v_saved;
end;
$$;
revoke all on function public.save_restock_snapshots() from public, anon, authenticated, service_role;

-- 2:10 in the morning in Manila (18:10 UTC). Where pg_cron does not exist (the test databases) nothing is scheduled.
do $do$ begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'no pg_cron here: the daily snapshot is not scheduled';
    return;
  end if;
  perform cron.schedule('verity-restock-snapshot', '10 18 * * *', 'select public.save_restock_snapshots()');
end $do$;
