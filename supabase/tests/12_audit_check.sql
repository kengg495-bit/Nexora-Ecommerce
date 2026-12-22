-- Phase 6.1 checks: the audit's product losses use delivered orders only and follow the money rules.
-- Run after 11 (reuses Sun Skin: owner 6666…, staff 7777…). Fake data only.
\set ON_ERROR_STOP on
select id as bid from public.businesses where name = 'Sun Skin' \gset
set nx.bid = :'bid';

-- The owner: one row per product, and the split adds back up to the delivered orders' profit
-- (order_profit shows rows only to people who may see money, so this runs as the owner).
set role authenticated;
set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';
do $$ declare b uuid := current_setting('nx.bid')::uuid; by_product bigint; by_order bigint; n bigint; rows_seen int; begin
  select coalesce(sum(p.contribution_centavos), 0), count(*) into by_order, n
  from public.order_profit p
  where p.status = 'delivered'
    and exists (select 1 from public.order_items oi where oi.order_id = p.order_id and oi.business_id = b);
  assert n > 0, 'Sun Skin has delivered orders with items';
  select count(*), coalesce(sum(delivered_profit_centavos), 0) into rows_seen, by_product
  from public.audit_product_losses(b, '2000-01-01', '2100-01-01');
  assert rows_seen > 0, 'owner sees product losses';
  assert abs(by_product - by_order) <= n, format('delivered only: %s by product vs %s by order', by_product, by_order);
end $$;
reset role;

-- Staff do not see money
set role authenticated;
set request.jwt.claim.sub = '77777777-7777-7777-7777-777777777777';
do $$ begin
  assert (select count(*) from public.audit_product_losses(current_setting('nx.bid')::uuid, '2000-01-01', '2100-01-01')) = 0,
    'staff see no product losses';
end $$;
reset role;

select 'audit checks passed';
