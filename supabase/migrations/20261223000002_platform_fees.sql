-- Phase 5.4: platform fees for Shopee and TikTok Shop when the file has no fee column.
--
-- Most order files from Facebook/Instagram sellers have no marketplace fee, and many Shopee and
-- TikTok Shop exports leave it out too, so profit looked too good on marketplace orders. Each
-- business now keeps an estimated rate per platform (a % of the order total plus a fixed fee per
-- order). order_profit uses it only when the order has no fee of its own; a fee from the order
-- file or a payout report always wins. Facebook, Instagram, website and other channels have no
-- platform fee (the courier COD fee is counted separately).
--
-- Default rates (checked 2026-12-22 from public seller guides; owners change them in Settings):
--   Shopee Marketplace: commission ~9.5% (8.5–10.5% by category) + transaction 2.24% + Seller Growth
--     Support 1% = 12.74%, plus ₱5 per order. The 5.6% Platform Shipping Fee (capped ₱100) is left
--     out because only sellers on that program pay it; they can add it in Settings.
--   TikTok Shop: default commission 6.7% + transaction 2.24% = 8.94%, plus ₱5 per order.
-- New sellers in a 90-day 0% commission period should lower these in Settings.

alter table public.businesses
  add column if not exists shopee_fee_bps            integer not null default 1274 check (shopee_fee_bps between 0 and 5000),
  add column if not exists shopee_order_fee_centavos integer not null default 500  check (shopee_order_fee_centavos between 0 and 100000),
  add column if not exists tiktok_fee_bps            integer not null default 894  check (tiktok_fee_bps between 0 and 5000),
  add column if not exists tiktok_order_fee_centavos integer not null default 500  check (tiktok_order_fee_centavos between 0 and 100000);

-- Same view as 20261217000001, with the estimated platform fee and one new column at the end.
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
    -- A fee from the file or payout report wins. Without one, Shopee and TikTok Shop orders get the
    -- business's estimated rate (Settings → Platform fees); other channels have no platform fee.
    case
      when o.platform_fee_centavos > 0 then o.platform_fee_centavos
      when o.channel = 'shopee' then
        round(greatest(0, coalesce(i.items_revenue, 0) - o.discount_centavos + o.shipping_fee_charged_centavos)::numeric
              * b.shopee_fee_bps / 10000)::bigint + b.shopee_order_fee_centavos
      when o.channel = 'tiktok' then
        round(greatest(0, coalesce(i.items_revenue, 0) - o.discount_centavos + o.shipping_fee_charged_centavos)::numeric
              * b.tiktok_fee_bps / 10000)::bigint + b.tiktok_order_fee_centavos
      else 0
    end                                                              as platform_fee,
    (o.platform_fee_centavos = 0 and o.channel in ('shopee', 'tiktok')) as platform_fee_is_estimate,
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
         (status = 'delivered' and not collection_fee_is_estimate and not platform_fee_is_estimate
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
  platform_fee as platform_fee_centavos,
  -- new in Phase 5.4
  platform_fee_is_estimate
from calc;
