-- =====================================================================
-- Phase 5: Money recovery. Money couriers and platforms still owe the business, found from the
-- orders and remittance reports already uploaded:
--   unpaid          delivered, but the courier or platform has not paid out after N days
--   underpaid       paid out, but less than the order minus the COD fee
--   lost_return     a returned parcel that was lost (the courier should pay its cost)
--   damaged_return  a returned parcel that came back damaged
--   return_late     a returned parcel that has not arrived back after N days
-- Verity finds the cases and writes the claim message; a person files it with the courier or
-- platform and records what happened. Nothing is sent anywhere by Verity.
-- =====================================================================

-- ---------- 1. What happened to each claim ----------
create table if not exists public.recovery_claims (
  id               uuid primary key default gen_random_uuid(),
  business_id      uuid not null references public.businesses (id) on delete cascade,
  order_id         uuid not null,
  kind             text not null check (kind in ('unpaid', 'underpaid', 'lost_return', 'damaged_return', 'return_late')),
  status           text not null check (status in ('filed', 'won', 'lost', 'dismissed')),
  amount_centavos  bigint not null default 0 check (amount_centavos >= 0), -- what was claimed, or won
  note             text,
  filed_at         timestamptz,
  resolved_at      timestamptz,
  updated_by       uuid references auth.users (id) default auth.uid(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (business_id, order_id, kind),
  foreign key (order_id, business_id) references public.orders (id, business_id) on delete cascade
);
create index if not exists recovery_claims_business_idx on public.recovery_claims (business_id, status);

alter table public.recovery_claims enable row level security;
-- Money roles read; changes go through set_recovery_claim only.
drop policy if exists recovery_claims_select on public.recovery_claims;
create policy recovery_claims_select on public.recovery_claims
  for select to authenticated using (public.can_see_money(business_id));
revoke all on public.recovery_claims from anon;
grant select on public.recovery_claims to authenticated;

-- ---------- 2. The cases ----------
create or replace function public.recovery_cases(
  p_business_id uuid, p_unpaid_days int default 10, p_return_days int default 14
)
returns table (
  order_id uuid, external_ref text, channel public.sales_channel, courier text, tracking_number text,
  order_date date, customer_name text, kind text, amount_centavos bigint,
  expected_centavos bigint, settled_centavos bigint, settled_on date, delivered_on date,
  claim_status text, claim_amount_centavos bigint, claim_note text, claim_updated_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  with o as (
    -- What the courier or platform should pay out: the amount collected minus its COD fee, and for
    -- marketplaces minus their commission too.
    select o.*, p.collection_fee_centavos as fee, p.cogs_centavos as cogs,
           o.collect_amount_centavos - p.collection_fee_centavos
             - case when o.collected_by = 'platform' then o.platform_fee_centavos else 0 end as expected,
           coalesce(o.delivered_at::date, o.order_date + 4) as delivered_on
    from public.orders o
    join public.order_profit p on p.order_id = o.id
    where o.business_id = p_business_id and public.can_see_money(p_business_id)
  ),
  cases as (
    -- Delivered, still not paid out.
    select o.*, 'unpaid'::text as kind, o.expected as amount
    from o
    where o.status = 'delivered' and o.payment_method in ('cod', 'cop', 'marketplace')
      and o.collected_by in ('courier', 'platform')
      and o.settlement_status in ('pending', 'disputed')
      and o.delivered_on < current_date - p_unpaid_days
    union all
    -- Paid out, but short by more than ₱5 or 2% (an estimated fee can be a little off).
    select o.*, 'underpaid', o.expected - o.settled_amount_centavos
    from o
    where o.status = 'delivered' and o.settlement_status = 'settled'
      and o.collected_by in ('courier', 'platform') and o.settled_amount_centavos is not null
      and o.expected - o.settled_amount_centavos > greatest(500, o.collect_amount_centavos / 50)
    union all
    select o.*, case o.return_condition when 'lost' then 'lost_return' else 'damaged_return' end, o.cogs
    from o
    where o.status in ('refused', 'failed_delivery', 'unclaimed', 'returned_to_seller')
      and o.return_condition in ('lost', 'damaged') and o.cogs > 0
    union all
    select o.*, 'return_late', o.cogs
    from o
    where o.status in ('refused', 'failed_delivery', 'unclaimed', 'returned_to_seller')
      and o.return_condition is null and o.returned_at is null and o.cogs > 0
      and coalesce(o.shipped_at::date, o.order_date) < current_date - p_return_days
  )
  select c.id, c.external_ref, c.channel, c.courier, c.tracking_number, c.order_date, c.customer_name,
         c.kind, c.amount, c.expected, c.settled_amount_centavos, c.settled_on,
         c.delivered_on, r.status, r.amount_centavos, r.note, r.updated_at
  from cases c
  left join public.recovery_claims r on r.business_id = c.business_id and r.order_id = c.id and r.kind = c.kind
  where c.amount > 0
  order by c.amount desc;
$$;

-- ---------- 3. Recording what happened ----------
-- Owner, admin and finance only (they see the money and do the follow-up). Status null = back to "to do".
create or replace function public.set_recovery_claim(
  p_business_id uuid, p_order_id uuid, p_kind text, p_status text,
  p_amount_centavos bigint default null, p_note text default null
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role(p_business_id, '{owner,admin,finance}') then
    raise exception 'only the owner, an admin or finance can update claims';
  end if;
  if not exists (select 1 from public.orders where id = p_order_id and business_id = p_business_id) then
    raise exception 'order not found';
  end if;
  if p_status is null then
    delete from public.recovery_claims where business_id = p_business_id and order_id = p_order_id and kind = p_kind;
    return;
  end if;
  if p_status = 'won' and coalesce(p_amount_centavos, 0) <= 0
     and not exists (select 1 from public.recovery_claims where business_id = p_business_id and order_id = p_order_id
                     and kind = p_kind and amount_centavos > 0) then
    raise exception 'type the amount received';
  end if;
  insert into public.recovery_claims as r (business_id, order_id, kind, status, amount_centavos, note, filed_at, resolved_at, updated_by)
  values (p_business_id, p_order_id, p_kind, p_status,
          -- Filing with no amount keeps the amount of the case, so "Won" has a number to start from.
          coalesce(nullif(p_amount_centavos, 0),
                   (select c.amount_centavos from public.recovery_cases(p_business_id) c where c.order_id = p_order_id and c.kind = p_kind),
                   0),
          nullif(trim(p_note), ''),
          now(), case when p_status <> 'filed' then now() end, auth.uid())
  on conflict (business_id, order_id, kind) do update set
    status = excluded.status,
    amount_centavos = coalesce(nullif(p_amount_centavos, 0), r.amount_centavos),
    note = coalesce(excluded.note, r.note),
    resolved_at = case when excluded.status <> 'filed' then now() end,
    updated_by = auth.uid(),
    updated_at = now();
end;
$$;

revoke all on function public.recovery_cases(uuid, int, int) from public, anon;
revoke all on function public.set_recovery_claim(uuid, uuid, text, text, bigint, text) from public, anon;
grant execute on function public.recovery_cases(uuid, int, int) to authenticated;
grant execute on function public.set_recovery_claim(uuid, uuid, text, text, bigint, text) to authenticated;
