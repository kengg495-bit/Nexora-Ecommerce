-- =====================================================================
-- Nexora profit rules: deterministic SQL. AI never calculates money.
-- Status: PLAN ONLY. Do not run on Supabase until KENNETH approves.
-- All amounts are bigint centavos. Percentages are basis points (10000 = 100%).
-- Rounding: round() on numeric = half away from zero, to the nearest centavo.
-- =====================================================================

-- ---------- Per-order profit ----------
-- security_invoker = true: the view runs with the caller's permissions,
-- so row level security still hides other businesses' orders.
create or replace view public.order_profit
with (security_invoker = true) as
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
    b.est_delivery_rate_bps,
    coalesce(i.items_revenue, 0) - o.discount_centavos + o.shipping_fee_charged_centavos as revenue,
    coalesce(i.cogs, 0)            as cogs,
    o.shipping_cost_centavos       as shipping_cost,
    o.packaging_cost_centavos      as packaging_cost,
    o.platform_fee_centavos        as platform_fee,
    -- Rule E1: courier collects (COD or COP) and fee unknown = amount to collect x business collection fee %
    case when o.collected_by <> 'courier' then coalesce(o.collection_fee_centavos, 0)
         else coalesce(o.collection_fee_centavos,
                       round(o.collect_amount_centavos::numeric * b.collection_fee_bps / 10000)::bigint)
    end                                                              as collection_fee,
    (o.collected_by = 'courier' and o.collection_fee_centavos is null) as collection_fee_is_estimate,
    -- Rule E2: unknown return shipping = forward shipping x business RTS fee %
    coalesce(o.return_shipping_cost_centavos,
             round(o.shipping_cost_centavos::numeric * b.rts_fee_bps / 10000)::bigint) as return_shipping,
    (o.return_shipping_cost_centavos is null)                        as return_fee_is_estimate
  from public.orders o
  join public.businesses b on b.id = o.business_id
  left join items i on i.order_id = o.id
),
calc as (
  select base.*,
    -- Rule P1: profit if delivered
    revenue - cogs - shipping_cost - packaging_cost - collection_fee - platform_fee as profit_if_delivered,
    -- Rule P2: loss if returned to seller (RTS). Goods lost only if damaged or lost.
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
    when status = 'delivered' then profit_if_delivered                                        -- P1
    when status in ('refused', 'failed_delivery', 'unclaimed', 'returned_to_seller') then profit_if_rts -- P2
    when status = 'cancelled' then 0                                                          -- P3
    -- P4: still open (pending, confirmed, shipped) = weighted by expected delivery rate
    else round(( profit_if_delivered::numeric * est_delivery_rate_bps
               + profit_if_rts::numeric * (10000 - est_delivery_rate_bps)) / 10000)::bigint
  end as contribution_centavos,
  -- V1: an order is verified only if the seller marked it verified with evidence,
  -- its outcome is final, and none of its money fields are estimates.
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
  -- K2: delivered but not yet settled = money the courier, platform or buyer still owes
  case when status = 'delivered' and settlement_status in ('pending', 'disputed')
       then collect_amount_centavos - collection_fee else 0
  end as awaiting_settlement_centavos,
  -- K3: credit-terms orders past their due date and still unpaid
  case when payment_method = 'credit_terms' and status = 'delivered'
        and settlement_status in ('pending', 'disputed') and payment_due_date < current_date
       then collect_amount_centavos else 0
  end as overdue_centavos
from calc;

grant select on public.order_profit to authenticated;

-- ---------- Business profit summary for a date range ----------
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
    where business_id = p_business_id and spend_date between p_from and p_to
  ),
  e as (
    select coalesce(sum(amount_centavos), 0)::bigint as total,
           coalesce(sum(amount_centavos) filter (where data_confidence = 'estimated'), 0)::bigint as est
    from public.expenses
    where business_id = p_business_id and expense_date between p_from and p_to
  )
  select
    oa.n, oa.delivered, oa.rts, oa.open_n,
    -- K1: RTS rate = RTS orders / (delivered + RTS orders)
    case when oa.delivered + oa.rts = 0 then null
         else (oa.rts * 10000 / (oa.delivered + oa.rts))::integer end,
    oa.ver, oa.all_orders,
    a.total, a.est,
    e.total, e.est,
    -- S1: verified profit = verified orders only, minus ALL ad spend and expenses
    oa.ver - a.total - e.total,
    -- S2: estimated profit = every order (estimates for open ones), minus ALL ad spend and expenses
    oa.all_orders - a.total - e.total,
    oa.awaiting,
    oa.overdue
  from oa, a, e;
$$;

revoke execute on function public.profit_summary(uuid, date, date) from public, anon;
grant execute on function public.profit_summary(uuid, date, date) to authenticated;
