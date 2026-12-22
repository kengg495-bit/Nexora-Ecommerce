-- =====================================================================
-- Phase 5.6: Money recovery matching. Every line of a courier remittance or platform payout
-- report is kept and checked against the orders:
--   fee_overcharged  the courier's COD fee is higher than the rate the business agreed
--                    (Settings → Estimate rules) by more than ₱5 and a quarter
--   double_fee       the same order was charged a fee on two or more report lines
--   (unmatched)      report lines with no order: listed on Money recovery to check by hand
-- "underpaid" and "unpaid" stay as they were. Nothing is sent anywhere by Verity.
-- =====================================================================

-- ---------- 1. Report lines ----------
create table if not exists public.settlement_lines (
  id                       uuid primary key default gen_random_uuid(),
  business_id              uuid not null references public.businesses (id) on delete cascade,
  import_id                uuid,
  source                   text,
  row_no                   integer not null default 0,
  ref                      text,
  order_id                 uuid,
  settled_amount_centavos  bigint,
  collection_fee_centavos  bigint,
  settled_on               date,
  created_at               timestamptz not null default now(),
  foreign key (order_id, business_id) references public.orders (id, business_id) on delete cascade
);
create unique index if not exists settlement_lines_dedupe on public.settlement_lines
  (business_id, coalesce(ref, ''), row_no, coalesce(settled_on, '1900-01-01'::date),
   coalesce(settled_amount_centavos, -1), coalesce(collection_fee_centavos, -1));
create index if not exists settlement_lines_order_idx on public.settlement_lines (business_id, order_id);

alter table public.settlement_lines enable row level security;
-- Money roles read. Anyone who may upload reports (owner, admin, staff) adds lines through the import.
drop policy if exists settlement_lines_select on public.settlement_lines;
create policy settlement_lines_select on public.settlement_lines
  for select to authenticated using (public.can_see_money(business_id));
drop policy if exists settlement_lines_insert on public.settlement_lines;
create policy settlement_lines_insert on public.settlement_lines
  for insert to authenticated with check (public.has_role(business_id, '{owner,admin,staff}'));
revoke all on public.settlement_lines from anon;
grant select, insert on public.settlement_lines to authenticated;

-- ---------- 2. New claim kinds ----------
alter table public.recovery_claims drop constraint if exists recovery_claims_kind_check;
alter table public.recovery_claims add constraint recovery_claims_kind_check check (kind in
  ('unpaid', 'underpaid', 'lost_return', 'damaged_return', 'return_late', 'fee_overcharged', 'double_fee'));

-- ---------- 3. Settlement import keeps every line (same as 20261217000001 otherwise) ----------
create or replace function public.apply_settlement_report(p_business_id uuid, p_import_id uuid, p_source text, p_rows jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  r jsonb;
  v_id uuid;
  matched int := 0;
  settled int := 0;
  errors jsonb := '[]'::jsonb;
begin
  if not public.has_role(p_business_id, '{owner,admin,staff}') then
    raise exception 'not allowed to import for this business';
  end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    v_id := null;
    select id into v_id from public.orders
    where business_id = p_business_id and (external_ref = r ->> 'ref' or tracking_number = r ->> 'ref')
    order by (external_ref = r ->> 'ref') desc limit 1;
    -- Keep every line, matched or not, so Money recovery can check it. The same file uploaded
    -- again adds nothing (same row, order, date, amount and fee).
    begin
      insert into public.settlement_lines (business_id, import_id, source, row_no, ref, order_id,
                                           settled_amount_centavos, collection_fee_centavos, settled_on)
      values (p_business_id, p_import_id, left(p_source, 200), coalesce((r ->> 'row')::int, 0), left(r ->> 'ref', 200), v_id,
              (r ->> 'settled_amount')::bigint, (r ->> 'collection_fee')::bigint, (r ->> 'settled_on')::date)
      on conflict do nothing;
    exception when others then null; -- a bad line is still reported below
    end;
    begin
      if v_id is null then
        raise exception 'no order with number or tracking "%"', r ->> 'ref';
      end if;
      update public.orders set
        status = coalesce((r ->> 'status')::public.order_status, status),
        collection_fee_centavos = coalesce((r ->> 'collection_fee')::bigint, collection_fee_centavos),
        shipping_cost_centavos = coalesce((r ->> 'shipping_cost')::bigint, shipping_cost_centavos),
        return_shipping_cost_centavos = coalesce((r ->> 'return_shipping')::bigint, return_shipping_cost_centavos),
        delivered_at = case when (r ->> 'status') = 'delivered' then coalesce(delivered_at, now()) else delivered_at end,
        settlement_status = case when r ? 'settled_amount' and r ? 'settled_on' and payment_method <> 'prepaid'
                                 then 'settled'::public.settlement_status else settlement_status end,
        settled_amount_centavos = case when r ? 'settled_amount' and r ? 'settled_on' and payment_method <> 'prepaid'
                                       then (r ->> 'settled_amount')::bigint else settled_amount_centavos end,
        settled_on = case when r ? 'settled_amount' and r ? 'settled_on' and payment_method <> 'prepaid'
                          then (r ->> 'settled_on')::date else settled_on end,
        settlement_ref = coalesce(p_source, settlement_ref),
        data_confidence = 'verified',
        verification_source = left(coalesce(p_source, 'report') || ' (import ' || p_import_id || ')', 300),
        verified_at = now(),
        verified_by = auth.uid()
      where id = v_id;
      matched := matched + 1;
      if r ? 'settled_amount' and r ? 'settled_on' then settled := settled + 1; end if;
    exception when others then
      errors := errors || jsonb_build_object('row', (r ->> 'row')::int, 'ref', r ->> 'ref', 'message', sqlerrm);
    end;
  end loop;
  return jsonb_build_object('matched', matched, 'settled', settled, 'errors', errors);
end;
$$;

-- ---------- 4. The cases, with the two new kinds (same as 20261220000001 otherwise) ----------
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
           coalesce(o.delivered_at::date, o.order_date + 4) as delivered_on,
           -- The COD fee the business agreed to (Settings → Estimate rules), to catch a fee that is too high.
           round(o.collect_amount_centavos::numeric * b.collection_fee_bps / 10000)::bigint as agreed_fee
    from public.orders o
    join public.order_profit p on p.order_id = o.id
    join public.businesses b on b.id = o.business_id
    where o.business_id = p_business_id and public.can_see_money(p_business_id)
  ),
  -- Report lines per order: the same order charged a fee on more than one line.
  lines as (
    select l.order_id,
           count(*) filter (where l.collection_fee_centavos > 0) as fee_lines,
           coalesce(sum(l.collection_fee_centavos), 0) - coalesce(max(l.collection_fee_centavos), 0) as extra_fees
    from public.settlement_lines l
    where l.business_id = p_business_id and l.order_id is not null
    group by l.order_id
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
    -- The courier's COD fee is higher than the agreed rate by more than ₱5 and a quarter.
    select o.*, 'fee_overcharged', o.collection_fee_centavos - o.agreed_fee
    from o
    where o.status = 'delivered' and o.collected_by = 'courier' and o.collection_fee_centavos is not null
      and o.collection_fee_centavos - o.agreed_fee > greatest(500, o.agreed_fee / 4)
    union all
    -- The same order was charged a fee on two or more report lines.
    select o.*, 'double_fee', l.extra_fees
    from o join lines l on l.order_id = o.id
    where l.fee_lines >= 2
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

-- ---------- 5. Report lines that match no order (checked again each time, so a later order upload clears them) ----------
create or replace function public.recovery_unmatched_lines(p_business_id uuid)
returns table (ref text, settled_amount_centavos bigint, collection_fee_centavos bigint, settled_on date, source text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select l.ref, l.settled_amount_centavos, l.collection_fee_centavos, l.settled_on, l.source, l.created_at
  from public.settlement_lines l
  where l.business_id = p_business_id and public.can_see_money(p_business_id)
    and l.order_id is null and coalesce(l.ref, '') <> ''
    and not exists (select 1 from public.orders o where o.business_id = l.business_id
                    and (o.external_ref = l.ref or o.tracking_number = l.ref))
  order by l.created_at desc, l.row_no
  limit 200;
$$;
revoke all on function public.recovery_unmatched_lines(uuid) from public, anon;
grant execute on function public.recovery_unmatched_lines(uuid) to authenticated;
