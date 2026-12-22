-- Phase 6.1 Profit Leak Audit: each product's profit from delivered orders only.
-- profit_by_product mixes in returned parcels, which the audit already shows as their own leak. Using delivered
-- orders here keeps the audit from counting a return twice, and "loses money on every sale" stays true.
create or replace function public.audit_product_losses(p_business_id uuid, p_from date, p_to date)
returns table (
  product_id                uuid,
  product_name              text,
  units_delivered           bigint,
  delivered_profit_centavos bigint
)
language sql stable security definer set search_path = '' as $$
  with lines as (
    select oi.order_id, oi.product_id, oi.product_name, oi.quantity,
           oi.quantity::bigint * oi.unit_price_centavos as line_value,
           sum(oi.quantity::bigint * oi.unit_price_centavos) over (partition by oi.order_id) as order_value,
           count(*) over (partition by oi.order_id) as order_lines
    from public.order_items oi
    where oi.business_id = p_business_id
  )
  select l.product_id,
         min(l.product_name),
         sum(l.quantity)::bigint,
         sum(round(p.contribution_centavos::numeric *
                   case when l.order_value > 0 then l.line_value::numeric / l.order_value
                        else 1::numeric / l.order_lines end))::bigint
  from lines l
  join public.order_profit p on p.order_id = l.order_id
  where p.order_date between p_from and p_to
    and p.status = 'delivered'
    and public.can_see_money(p_business_id)
  group by l.product_id, case when l.product_id is null then l.product_name end
  order by 4 asc;
$$;
revoke all on function public.audit_product_losses(uuid, date, date) from public, anon;
grant execute on function public.audit_product_losses(uuid, date, date) to authenticated;
