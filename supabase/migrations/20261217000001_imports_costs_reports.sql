-- =====================================================================
-- Phase 2: CSV imports, product costs hidden from staff, profit reports.
-- Money is bigint centavos. Percentages are basis points (10000 = 100%).
-- Every number on the dashboard comes from these SQL rules, never from AI.
-- =====================================================================

-- ---------- 1. Who may see money (profit, costs, ad spend) ----------
-- Staff run the day-to-day work but never see what the owner pays for goods or earns.
create or replace function public.can_see_money(p_business_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.has_role(p_business_id, '{owner,admin,viewer,partner}');
$$;
revoke execute on function public.can_see_money(uuid) from public, anon;
grant execute on function public.can_see_money(uuid) to authenticated;

-- ---------- 2. Hide unit costs from direct reads ----------
-- Row level security decides WHICH rows a member sees; column grants decide WHICH columns.
-- Nobody reads unit_cost_centavos directly any more. Owners, admins, viewers and partners
-- read costs through order_profit and products_with_costs() below.
revoke select on public.products, public.order_items from authenticated;
grant select (id, business_id, sku, name, selling_price_centavos, is_active, created_at, updated_at)
  on public.products to authenticated;
grant select (id, business_id, order_id, product_id, product_name, quantity, unit_price_centavos, created_at, updated_at)
  on public.order_items to authenticated;

-- Only the owner or an admin may set or change a cost.
create or replace function public.guard_unit_cost()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.unit_cost_centavos is not null and new.unit_cost_centavos <> 0
       and not public.has_role(new.business_id, '{owner,admin}') then
      raise exception 'only the owner or an admin can set costs';
    end if;
  elsif new.unit_cost_centavos is distinct from old.unit_cost_centavos
        and not public.has_role(new.business_id, '{owner,admin}') then
    raise exception 'only the owner or an admin can change costs';
  end if;
  return new;
end;
$$;
create trigger products_guard_cost before insert or update of unit_cost_centavos on public.products
  for each row execute function public.guard_unit_cost();
create trigger order_items_guard_cost before insert or update of unit_cost_centavos on public.order_items
  for each row execute function public.guard_unit_cost();

-- Order items freeze the product's cost at the time of the order. When the cost is left out
-- (staff imports, or a file without costs), take it from the product, else 0.
create or replace function public.order_items_fill_cost()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.unit_cost_centavos is null then
    select p.unit_cost_centavos into new.unit_cost_centavos
    from public.products p where p.id = new.product_id and p.business_id = new.business_id;
    new.unit_cost_centavos := coalesce(new.unit_cost_centavos, 0);
  end if;
  return new;
end;
$$;
-- Named so it runs after the guard (triggers fire in name order).
create trigger order_items_xfill_cost before insert on public.order_items
  for each row execute function public.order_items_fill_cost();

-- Sellers usually import old orders first and type costs later. When a product's cost is set,
-- past order lines of that product that still have no cost (0) take the new cost.
-- Lines that already have a cost keep it: costs are frozen once known.
create or replace function public.products_backfill_cost()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.unit_cost_centavos > 0 and new.unit_cost_centavos is distinct from old.unit_cost_centavos then
    update public.order_items set unit_cost_centavos = new.unit_cost_centavos
    where product_id = new.id and business_id = new.business_id and unit_cost_centavos = 0;
  end if;
  return new;
end;
$$;
create trigger products_backfill_cost after update of unit_cost_centavos on public.products
  for each row execute function public.products_backfill_cost();

-- ---------- 3. Per-order profit, readable only by money roles ----------
-- This view runs with its owner's rights (it must read the hidden cost columns) and returns
-- only rows of businesses where the caller can see money. Same rules P1-P4, E1-E2, V1, K2-K3
-- as before; new columns are added at the end.
create or replace view public.order_profit
with (security_invoker = false) as
with items as (
  select order_id,
         sum(quantity::bigint * unit_price_centavos)::bigint as items_revenue,
         sum(quantity::bigint * unit_cost_centavos)::bigint  as cogs
  from public.order_items
  group by order_id
),
base as (
  select
    o.id            as order_id,
    o.business_id,
    o.order_date,
    o.status,
    o.payment_method,
    o.collected_by,
    o.settlement_status,
    o.payment_due_date,
    o.return_condition,
    o.data_confidence,
    o.collect_amount_centavos,
    o.channel,
    o.external_ref,
    b.est_delivery_rate_bps,
    coalesce(i.items_revenue, 0) - o.discount_centavos + o.shipping_fee_charged_centavos as revenue,
    coalesce(i.cogs, 0)            as cogs,
    o.shipping_cost_centavos       as shipping_cost,
    o.packaging_cost_centavos      as packaging_cost,
    o.platform_fee_centavos        as platform_fee,
    case when o.collected_by <> 'courier' then coalesce(o.collection_fee_centavos, 0)
         else coalesce(o.collection_fee_centavos,
                       round(o.collect_amount_centavos::numeric * b.collection_fee_bps / 10000)::bigint)
    end                                                              as collection_fee,
    (o.collected_by = 'courier' and o.collection_fee_centavos is null) as collection_fee_is_estimate,
    coalesce(o.return_shipping_cost_centavos,
             round(o.shipping_cost_centavos::numeric * b.rts_fee_bps / 10000)::bigint) as return_shipping,
    (o.return_shipping_cost_centavos is null)                        as return_fee_is_estimate
  from public.orders o
  join public.businesses b on b.id = o.business_id
  left join items i on i.order_id = o.id
  where public.can_see_money(o.business_id)
),
calc as (
  select base.*,
    revenue - cogs - shipping_cost - packaging_cost - collection_fee - platform_fee as profit_if_delivered,
    -(shipping_cost + return_shipping + packaging_cost
      + case when return_condition in ('damaged', 'lost') then cogs else 0 end) as profit_if_rts
  from base
)
select
  order_id,
  business_id,
  order_date,
  status,
  payment_method,
  revenue       as revenue_centavos,
  cogs          as cogs_centavos,
  collected_by,
  collection_fee as collection_fee_centavos,
  return_shipping as return_shipping_centavos,
  profit_if_delivered as profit_if_delivered_centavos,
  profit_if_rts       as profit_if_rts_centavos,
  case
    when status = 'delivered' then profit_if_delivered
    when status in ('refused', 'failed_delivery', 'unclaimed', 'returned_to_seller') then profit_if_rts
    when status = 'cancelled' then 0
    else round(( profit_if_delivered::numeric * est_delivery_rate_bps
               + profit_if_rts::numeric * (10000 - est_delivery_rate_bps)) / 10000)::bigint
  end as contribution_centavos,
  case
    when data_confidence = 'verified' and (
         (status = 'delivered' and not collection_fee_is_estimate
            and (payment_method = 'prepaid' or settlement_status = 'settled'))
      or (status in ('refused', 'failed_delivery', 'unclaimed', 'returned_to_seller')
            and not return_fee_is_estimate and return_condition is not null)
      or status = 'cancelled')
    then 'verified'::public.data_confidence
    else 'estimated'::public.data_confidence
  end as confidence,
  case when status = 'delivered' and settlement_status in ('pending', 'disputed')
       then collect_amount_centavos - collection_fee else 0
  end as awaiting_settlement_centavos,
  case when payment_method = 'credit_terms' and status = 'delivered'
        and settlement_status in ('pending', 'disputed') and payment_due_date < current_date
       then collect_amount_centavos else 0
  end as overdue_centavos,
  -- new in Phase 2
  channel,
  external_ref,
  shipping_cost as shipping_cost_centavos,
  packaging_cost as packaging_cost_centavos,
  platform_fee as platform_fee_centavos
from calc;

revoke all on public.order_profit from anon;
grant select on public.order_profit to authenticated;

-- ---------- 4. Reports for the dashboard ----------
-- Products with their costs (money roles only), plus units sold in the last 30 days.
create or replace function public.products_with_costs(p_business_id uuid)
returns table (
  id uuid, sku text, name text, selling_price_centavos bigint, unit_cost_centavos bigint,
  is_active boolean, units_30d bigint
)
language sql stable security definer set search_path = '' as $$
  select p.id, p.sku, p.name, p.selling_price_centavos, p.unit_cost_centavos, p.is_active,
         coalesce((select sum(oi.quantity) from public.order_items oi
                   join public.orders o on o.id = oi.order_id
                   where oi.product_id = p.id and o.order_date >= current_date - 30), 0)::bigint
  from public.products p
  where p.business_id = p_business_id and public.can_see_money(p_business_id)
  order by p.name;
$$;

-- Where the money went, for a date range. The parts add up to estimated profit:
--   delivered_profit + rts_loss + open_expected - ad_spend - expenses = estimated profit (rule S2)
create or replace function public.profit_breakdown(p_business_id uuid, p_from date, p_to date)
returns table (
  delivered_revenue_centavos   bigint,
  delivered_cogs_centavos      bigint,
  delivered_shipping_centavos  bigint,  -- shipping + packaging the seller paid
  delivered_fees_centavos      bigint,  -- courier COD/COP fees + marketplace fees
  delivered_profit_centavos    bigint,
  rts_loss_centavos            bigint,  -- negative: what returned parcels cost
  open_expected_centavos       bigint,  -- orders still on the way, weighted by delivery rate
  ad_spend_centavos            bigint,
  expenses_centavos            bigint,
  estimated_profit_centavos    bigint,
  products_missing_cost        bigint   -- active products with no cost yet: profit is too high until set
)
language sql stable security invoker set search_path = '' as $$
  with o as (
    select * from public.order_profit
    where business_id = p_business_id and order_date between p_from and p_to
  ),
  d as (
    select
      coalesce(sum(revenue_centavos)                        filter (where status = 'delivered'), 0)::bigint as rev,
      coalesce(sum(cogs_centavos)                           filter (where status = 'delivered'), 0)::bigint as cogs,
      coalesce(sum(shipping_cost_centavos + packaging_cost_centavos) filter (where status = 'delivered'), 0)::bigint as ship,
      coalesce(sum(collection_fee_centavos + platform_fee_centavos)  filter (where status = 'delivered'), 0)::bigint as fees,
      coalesce(sum(contribution_centavos) filter (where status = 'delivered'), 0)::bigint as dprofit,
      coalesce(sum(contribution_centavos) filter (where status in ('refused', 'failed_delivery', 'unclaimed', 'returned_to_seller')), 0)::bigint as rts,
      coalesce(sum(contribution_centavos) filter (where status in ('pending', 'confirmed', 'shipped')), 0)::bigint as open_exp
    from o
  ),
  a as (select coalesce(sum(amount_centavos), 0)::bigint as total from public.ad_spend
        where business_id = p_business_id and spend_date between p_from and p_to and public.can_see_money(p_business_id)),
  e as (select coalesce(sum(amount_centavos), 0)::bigint as total from public.expenses
        where business_id = p_business_id and expense_date between p_from and p_to and public.can_see_money(p_business_id)),
  m as (select count(*) as n from public.products_with_costs(p_business_id) where is_active and unit_cost_centavos = 0)
  select d.rev, d.cogs, d.ship, d.fees, d.dprofit, d.rts, d.open_exp, a.total, e.total,
         d.dprofit + d.rts + d.open_exp - a.total - e.total, m.n
  from d, a, e, m;
$$;

-- Profit week by week (weeks start on Monday). Weeks with no activity are included as zero.
create or replace function public.profit_by_week(p_business_id uuid, p_from date, p_to date)
returns table (
  week_start                 date,
  orders_count               bigint,
  delivered_count            bigint,
  rts_count                  bigint,
  orders_profit_centavos     bigint,
  verified_orders_centavos   bigint,
  ad_spend_centavos          bigint,
  expenses_centavos          bigint,
  estimated_profit_centavos  bigint
)
language sql stable security invoker set search_path = '' as $$
  with w as (
    select gs::date as wk
    from generate_series(date_trunc('week', p_from::timestamp), date_trunc('week', p_to::timestamp), interval '1 week') gs
  ),
  o as (
    select date_trunc('week', order_date::timestamp)::date as wk,
           count(*) as n,
           count(*) filter (where status = 'delivered') as delivered,
           count(*) filter (where status in ('refused', 'failed_delivery', 'unclaimed', 'returned_to_seller')) as rts,
           sum(contribution_centavos)::bigint as profit,
           coalesce(sum(contribution_centavos) filter (where confidence = 'verified'), 0)::bigint as verified
    from public.order_profit
    where business_id = p_business_id and order_date between p_from and p_to
    group by 1
  ),
  a as (
    select date_trunc('week', spend_date::timestamp)::date as wk, sum(amount_centavos)::bigint as total
    from public.ad_spend
    where business_id = p_business_id and spend_date between p_from and p_to and public.can_see_money(p_business_id)
    group by 1
  ),
  e as (
    select date_trunc('week', expense_date::timestamp)::date as wk, sum(amount_centavos)::bigint as total
    from public.expenses
    where business_id = p_business_id and expense_date between p_from and p_to and public.can_see_money(p_business_id)
    group by 1
  )
  select w.wk,
         coalesce(o.n, 0), coalesce(o.delivered, 0), coalesce(o.rts, 0),
         coalesce(o.profit, 0), coalesce(o.verified, 0),
         coalesce(a.total, 0), coalesce(e.total, 0),
         coalesce(o.profit, 0) - coalesce(a.total, 0) - coalesce(e.total, 0)
  from w
  left join o on o.wk = w.wk
  left join a on a.wk = w.wk
  left join e on e.wk = w.wk
  where public.can_see_money(p_business_id)
  order by w.wk;
$$;

-- Profit per product. Each order's profit (after shipping, fees and RTS losses) is shared
-- among its lines by line value, so products that get returned a lot show it.
-- Rounded per line, so totals can differ from the order total by a few centavos.
create or replace function public.profit_by_product(p_business_id uuid, p_from date, p_to date)
returns table (
  product_id              uuid,
  product_name            text,
  orders_count            bigint,
  units_delivered         bigint,
  rts_orders              bigint,
  revenue_centavos        bigint,   -- delivered line value
  profit_centavos         bigint,   -- share of order contribution
  missing_cost            boolean
)
language sql stable security definer set search_path = '' as $$
  with lines as (
    select oi.order_id, oi.product_id, oi.product_name, oi.quantity,
           oi.quantity::bigint * oi.unit_price_centavos as line_value,
           oi.unit_cost_centavos,
           sum(oi.quantity::bigint * oi.unit_price_centavos) over (partition by oi.order_id) as order_value,
           count(*) over (partition by oi.order_id) as order_lines
    from public.order_items oi
    where oi.business_id = p_business_id
  ),
  joined as (
    select l.*, p.status, p.contribution_centavos,
           round(p.contribution_centavos::numeric *
                 case when l.order_value > 0 then l.line_value::numeric / l.order_value
                      else 1::numeric / l.order_lines end)::bigint as profit_share
    from lines l
    join public.order_profit p on p.order_id = l.order_id
    where p.order_date between p_from and p_to
  )
  select j.product_id,
         min(j.product_name),
         count(distinct j.order_id),
         coalesce(sum(j.quantity) filter (where j.status = 'delivered'), 0)::bigint,
         count(distinct j.order_id) filter (where j.status in ('refused', 'failed_delivery', 'unclaimed', 'returned_to_seller')),
         coalesce(sum(j.line_value) filter (where j.status = 'delivered'), 0)::bigint,
         sum(j.profit_share)::bigint,
         bool_or(j.unit_cost_centavos = 0)
  from joined j
  where public.can_see_money(p_business_id)
  group by j.product_id, case when j.product_id is null then j.product_name end
  order by 7 desc;
$$;

-- profit_summary reads order_profit, which now filters by money roles; ad spend and expenses
-- need the same filter so staff get zeros, not totals.
create or replace function public.profit_summary(p_business_id uuid, p_from date, p_to date)
returns table (
  orders_count                      bigint,
  delivered_count                   bigint,
  rts_count                         bigint,
  open_count                        bigint,
  rts_rate_bps                      integer,
  orders_verified_centavos          bigint,
  orders_all_centavos               bigint,
  ad_spend_centavos                 bigint,
  ad_spend_estimated_centavos       bigint,
  expenses_centavos                 bigint,
  expenses_estimated_centavos       bigint,
  verified_profit_centavos          bigint,
  estimated_profit_centavos         bigint,
  awaiting_settlement_centavos      bigint,
  overdue_centavos                  bigint
)
language sql stable security invoker set search_path = '' as $$
  with o as (
    select * from public.order_profit
    where business_id = p_business_id and order_date between p_from and p_to
  ),
  oa as (
    select
      count(*)                                                                          as n,
      count(*) filter (where status = 'delivered')                                      as delivered,
      count(*) filter (where status in ('refused', 'failed_delivery', 'unclaimed', 'returned_to_seller')) as rts,
      count(*) filter (where status in ('pending', 'confirmed', 'shipped'))             as open_n,
      coalesce(sum(contribution_centavos) filter (where confidence = 'verified'), 0)::bigint as ver,
      coalesce(sum(contribution_centavos), 0)::bigint                                   as all_orders,
      coalesce(sum(awaiting_settlement_centavos), 0)::bigint                            as awaiting,
      coalesce(sum(overdue_centavos), 0)::bigint                                        as overdue
    from o
  ),
  a as (
    select coalesce(sum(amount_centavos), 0)::bigint as total,
           coalesce(sum(amount_centavos) filter (where data_confidence = 'estimated'), 0)::bigint as est
    from public.ad_spend
    where business_id = p_business_id and spend_date between p_from and p_to and public.can_see_money(p_business_id)
  ),
  e as (
    select coalesce(sum(amount_centavos), 0)::bigint as total,
           coalesce(sum(amount_centavos) filter (where data_confidence = 'estimated'), 0)::bigint as est
    from public.expenses
    where business_id = p_business_id and expense_date between p_from and p_to and public.can_see_money(p_business_id)
  )
  select
    oa.n, oa.delivered, oa.rts, oa.open_n,
    case when oa.delivered + oa.rts = 0 then null
         else (oa.rts * 10000 / (oa.delivered + oa.rts))::integer end,
    oa.ver, oa.all_orders,
    a.total, a.est,
    e.total, e.est,
    oa.ver - a.total - e.total,
    oa.all_orders - a.total - e.total,
    oa.awaiting,
    oa.overdue
  from oa, a, e;
$$;

-- Ad spend is money: hide it from staff (expenses stay visible so staff can log receipts).
drop policy if exists ad_spend_select on public.ad_spend;
create policy ad_spend_select on public.ad_spend for select to authenticated using (public.can_see_money(business_id));

-- ---------- 5. Remembered column mappings ----------
-- "Map the columns once per file type": the same set of headers gets the same mapping next time.
create table public.import_mappings (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  kind         public.import_kind not null,
  header_key   text not null,            -- the file's column names, lower-cased, joined with |
  source_label text,                     -- e.g. 'Shopee orders'
  mapping      jsonb not null,           -- { "target field": "column name", ... } plus value maps
  created_by   uuid references auth.users (id) default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (business_id, kind, header_key)
);
create trigger import_mappings_updated_at before update on public.import_mappings
  for each row execute function public.set_updated_at();
alter table public.import_mappings enable row level security;
create policy import_mappings_select on public.import_mappings for select to authenticated using (public.is_member(business_id));
create policy import_mappings_insert on public.import_mappings for insert to authenticated with check (public.has_role(business_id, '{owner,admin,staff}'));
create policy import_mappings_update on public.import_mappings for update to authenticated
  using (public.has_role(business_id, '{owner,admin,staff}')) with check (public.has_role(business_id, '{owner,admin,staff}'));
create policy import_mappings_delete on public.import_mappings for delete to authenticated using (public.has_role(business_id, '{owner,admin}'));
grant select, insert, update, delete on public.import_mappings to authenticated;

create trigger data_imports_audit after insert or update or delete on public.data_imports
  for each row execute function public.write_audit_log();

-- ---------- 6. Import functions ----------
-- The web app reads the CSV, checks and converts each cell (dates, pesos to centavos, status words),
-- then sends clean rows here. These functions run with the caller's rights, so row level
-- security still applies. Each order is saved on its own: one bad order does not stop the rest.

-- Orders: one row per order line. Lines with the same "ref" belong to one order.
-- Row fields: row, ref, date, status, payment, channel, customer_name, customer_phone, province,
-- city, courier, tracking, sku, product, qty, unit_price, discount, shipping_fee_charged,
-- shipping_cost, platform_fee, collect_amount (money in centavos).
-- Security definer because a re-import replaces an order's lines, and staff (who may import)
-- may not delete lines by hand. It checks the role itself and touches only p_business_id's rows.
create or replace function public.import_orders(p_business_id uuid, p_import_id uuid, p_rows jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  g record;
  l jsonb;
  first jsonb;
  v_order_id uuid;
  v_product_id uuid;
  v_existing uuid;
  v_payment public.payment_method;
  v_items_total bigint;
  v_collect bigint;
  v_new boolean;
  v_lines int;
  v_new_products int;
  created int := 0;
  updated int := 0;
  lines int := 0;
  new_products int := 0;
  errors jsonb := '[]'::jsonb;
begin
  if not public.has_role(p_business_id, '{owner,admin,staff}') then
    raise exception 'not allowed to import for this business';
  end if;

  for g in
    select r ->> 'ref' as ref, jsonb_agg(r order by (r ->> 'row')::int) as rows
    from jsonb_array_elements(p_rows) r
    group by r ->> 'ref'
  loop
    begin
      v_lines := 0;
      v_new_products := 0;
      first := g.rows -> 0;
      if g.ref is null or g.ref = '' then
        raise exception 'missing order number';
      end if;
      v_payment := (first ->> 'payment')::public.payment_method;

      select coalesce(sum((x ->> 'qty')::bigint * (x ->> 'unit_price')::bigint), 0)
        into v_items_total from jsonb_array_elements(g.rows) x;
      -- What is still to be collected: COD/COP/credit = order total; marketplace = total minus
      -- the platform's fee (what the payout should be); prepaid = nothing.
      v_collect := case
        when first ? 'collect_amount' then (first ->> 'collect_amount')::bigint
        when v_payment = 'prepaid' then 0
        else greatest(0, v_items_total - coalesce((first ->> 'discount')::bigint, 0)
                         + coalesce((first ->> 'shipping_fee_charged')::bigint, 0)
                         - case when v_payment = 'marketplace' then coalesce((first ->> 'platform_fee')::bigint, 0) else 0 end)
      end;

      select id into v_existing from public.orders where business_id = p_business_id and external_ref = g.ref;

      if v_existing is null then
        insert into public.orders (
          business_id, external_ref, channel, order_date, customer_name, customer_phone, province, city,
          payment_method, status, discount_centavos, shipping_fee_charged_centavos, shipping_cost_centavos,
          platform_fee_centavos, collect_amount_centavos, courier, tracking_number, import_id,
          payment_due_date)
        values (
          p_business_id, g.ref, coalesce(first ->> 'channel', 'other')::public.sales_channel,
          (first ->> 'date')::date, first ->> 'customer_name', first ->> 'customer_phone',
          first ->> 'province', first ->> 'city', v_payment,
          coalesce(first ->> 'status', 'pending')::public.order_status,
          coalesce((first ->> 'discount')::bigint, 0), coalesce((first ->> 'shipping_fee_charged')::bigint, 0),
          coalesce((first ->> 'shipping_cost')::bigint, 0), coalesce((first ->> 'platform_fee')::bigint, 0),
          v_collect, first ->> 'courier', first ->> 'tracking', p_import_id,
          case when v_payment = 'credit_terms' then (first ->> 'date')::date + 30 end)
        returning id into v_order_id;
        v_new := true;
      else
        -- Re-importing a newer export: update what the file knows, keep what it does not.
        update public.orders set
          status = coalesce((first ->> 'status')::public.order_status, status),
          order_date = coalesce((first ->> 'date')::date, order_date),
          customer_name = coalesce(first ->> 'customer_name', customer_name),
          customer_phone = coalesce(first ->> 'customer_phone', customer_phone),
          province = coalesce(first ->> 'province', province),
          city = coalesce(first ->> 'city', city),
          discount_centavos = coalesce((first ->> 'discount')::bigint, discount_centavos),
          shipping_fee_charged_centavos = coalesce((first ->> 'shipping_fee_charged')::bigint, shipping_fee_charged_centavos),
          shipping_cost_centavos = coalesce((first ->> 'shipping_cost')::bigint, shipping_cost_centavos),
          platform_fee_centavos = coalesce((first ->> 'platform_fee')::bigint, platform_fee_centavos),
          collect_amount_centavos = case when payment_method = 'prepaid' then 0 else v_collect end,
          courier = coalesce(first ->> 'courier', courier),
          tracking_number = coalesce(first ->> 'tracking', tracking_number),
          import_id = p_import_id
        where id = v_existing;
        v_order_id := v_existing;
        delete from public.order_items where order_id = v_order_id and business_id = p_business_id;
        v_new := false;
      end if;

      for l in select * from jsonb_array_elements(g.rows) loop
        if coalesce(l ->> 'product', '') = '' then
          raise exception 'row %: missing product name', l ->> 'row';
        end if;
        v_product_id := null;
        if coalesce(l ->> 'sku', '') <> '' then
          select id into v_product_id from public.products where business_id = p_business_id and sku = l ->> 'sku';
        end if;
        if v_product_id is null then
          select id into v_product_id from public.products
          where business_id = p_business_id and lower(name) = lower(l ->> 'product')
            and (coalesce(l ->> 'sku', '') = '' or sku is null)
          order by created_at limit 1;
        end if;
        if v_product_id is null then
          insert into public.products (business_id, sku, name, selling_price_centavos)
          values (p_business_id, nullif(l ->> 'sku', ''), left(l ->> 'product', 200), (l ->> 'unit_price')::bigint)
          returning id into v_product_id;
          v_new_products := v_new_products + 1;
        end if;
        insert into public.order_items (business_id, order_id, product_id, product_name, quantity, unit_price_centavos)
        values (p_business_id, v_order_id, v_product_id, left(l ->> 'product', 200),
                (l ->> 'qty')::int, (l ->> 'unit_price')::bigint);
        v_lines := v_lines + 1;
      end loop;
      -- Count only orders that saved completely (variables are not rolled back on error).
      if v_new then created := created + 1; else updated := updated + 1; end if;
      lines := lines + v_lines;
      new_products := new_products + v_new_products;
    exception when others then
      errors := errors || jsonb_build_object('row', (g.rows -> 0 ->> 'row')::int, 'ref', g.ref, 'message', sqlerrm);
    end;
  end loop;

  return jsonb_build_object('orders_created', created, 'orders_updated', updated, 'lines', lines,
                            'products_created', new_products, 'errors', errors);
end;
$$;

-- Courier or marketplace report: delivery result, real fees and money remitted.
-- Matches each row to an order by order number or tracking number. A row with a remittance
-- (amount and date) marks the order settled and verified, with the report as evidence.
-- Row fields: row, ref, status, collection_fee, shipping_cost, return_shipping,
-- settled_amount, settled_on.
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
    begin
      select id into v_id from public.orders
      where business_id = p_business_id and (external_ref = r ->> 'ref' or tracking_number = r ->> 'ref')
      order by (external_ref = r ->> 'ref') desc limit 1;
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

-- Products with prices and (owner/admin only) costs. Matched by SKU, else by name.
-- Row fields: row, sku, name, price, cost.
create or replace function public.import_products(p_business_id uuid, p_rows jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  r jsonb;
  v_id uuid;
  created int := 0;
  updated int := 0;
  errors jsonb := '[]'::jsonb;
begin
  if not public.has_role(p_business_id, '{owner,admin,staff}') then
    raise exception 'not allowed to import for this business';
  end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    begin
      if coalesce(r ->> 'name', '') = '' then raise exception 'missing product name'; end if;
      v_id := null;
      if coalesce(r ->> 'sku', '') <> '' then
        select id into v_id from public.products where business_id = p_business_id and sku = r ->> 'sku';
      end if;
      if v_id is null then
        select id into v_id from public.products
        where business_id = p_business_id and lower(name) = lower(r ->> 'name') order by created_at limit 1;
      end if;
      if v_id is null then
        insert into public.products (business_id, sku, name, selling_price_centavos, unit_cost_centavos)
        values (p_business_id, nullif(r ->> 'sku', ''), left(r ->> 'name', 200),
                coalesce((r ->> 'price')::bigint, 0), coalesce((r ->> 'cost')::bigint, 0));
        created := created + 1;
      else
        update public.products set
          sku = coalesce(nullif(r ->> 'sku', ''), sku),
          selling_price_centavos = coalesce((r ->> 'price')::bigint, selling_price_centavos)
        where id = v_id;
        if r ? 'cost' then
          update public.products set unit_cost_centavos = (r ->> 'cost')::bigint
          where id = v_id and unit_cost_centavos is distinct from (r ->> 'cost')::bigint;
        end if;
        updated := updated + 1;
      end if;
    exception when others then
      errors := errors || jsonb_build_object('row', (r ->> 'row')::int, 'ref', r ->> 'name', 'message', sqlerrm);
    end;
  end loop;
  return jsonb_build_object('created', created, 'updated', updated, 'errors', errors);
end;
$$;

-- Ad spend per day and campaign. The same day + platform + campaign replaces the old amount,
-- so importing the same export twice does not double count.
-- Row fields: row, date, platform, campaign, amount.
create or replace function public.import_ad_spend(p_business_id uuid, p_import_id uuid, p_source text, p_rows jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  r jsonb;
  v_uuid uuid;
  created int := 0;
  updated int := 0;
  errors jsonb := '[]'::jsonb;
begin
  if not public.has_role(p_business_id, '{owner,admin}') then
    raise exception 'only the owner or an admin can import ad spend';
  end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    begin
      select id into v_uuid from public.ad_spend
      where business_id = p_business_id and spend_date = (r ->> 'date')::date
        and platform = (r ->> 'platform')::public.ad_platform
        and coalesce(campaign_name, '') = coalesce(r ->> 'campaign', '');
      if v_uuid is null then
        insert into public.ad_spend (business_id, spend_date, platform, campaign_name, amount_centavos,
                                     data_confidence, source, import_id)
        values (p_business_id, (r ->> 'date')::date, (r ->> 'platform')::public.ad_platform, r ->> 'campaign',
                (r ->> 'amount')::bigint, 'verified', p_source, p_import_id);
        created := created + 1;
      else
        update public.ad_spend set amount_centavos = (r ->> 'amount')::bigint, data_confidence = 'verified',
               source = p_source, import_id = p_import_id
        where id = v_uuid;
        updated := updated + 1;
      end if;
    exception when others then
      errors := errors || jsonb_build_object('row', (r ->> 'row')::int, 'ref', r ->> 'campaign', 'message', sqlerrm);
    end;
  end loop;
  return jsonb_build_object('created', created, 'updated', updated, 'errors', errors);
end;
$$;

-- ---------- 7. Grants ----------
revoke execute on function
  public.profit_breakdown(uuid, date, date), public.profit_by_week(uuid, date, date),
  public.profit_by_product(uuid, date, date), public.products_with_costs(uuid),
  public.profit_summary(uuid, date, date),
  public.import_orders(uuid, uuid, jsonb), public.apply_settlement_report(uuid, uuid, text, jsonb),
  public.import_products(uuid, jsonb), public.import_ad_spend(uuid, uuid, text, jsonb)
  from public, anon;
grant execute on function
  public.profit_breakdown(uuid, date, date), public.profit_by_week(uuid, date, date),
  public.profit_by_product(uuid, date, date), public.products_with_costs(uuid),
  public.profit_summary(uuid, date, date),
  public.import_orders(uuid, uuid, jsonb), public.apply_settlement_report(uuid, uuid, text, jsonb),
  public.import_products(uuid, jsonb), public.import_ad_spend(uuid, uuid, text, jsonb)
  to authenticated;
-- Trigger helpers are never called directly.
revoke execute on function public.guard_unit_cost(), public.order_items_fill_cost(), public.products_backfill_cost()
  from public, anon, authenticated;

-- ---------- 8. Starting guesses for new businesses ----------
-- Before any courier report arrives, estimates need a COD fee and a delivery rate. Zero fee and
-- 100% delivered (the old defaults) make profit look too good. Owners change these in
-- Settings → Estimate rules; existing businesses keep what they have.
alter table public.businesses
  alter column collection_fee_bps set default 200,
  alter column est_delivery_rate_bps set default 8500;
