-- Ads Analyst checks: tags are saved safely, the sums per campaign are right, and only people who see money get them.
-- Run after 22 (reuses Sun Skin: owner 6666…, staff 7777…, partner 8888…). June 2025 is used by no other check. Fake data only.
\set ON_ERROR_STOP on
select id as bid from public.businesses where name = 'Sun Skin' \gset
set nx.bid = :'bid';
set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';

insert into public.businesses (id, name, created_by) select '23eeeeee-9999-0000-0000-000000000001', 'Other Ads Shop', created_by
from public.businesses where id = :'bid';

-- Paid already on Facebook: no courier or platform fee. Each order is ₱1,000 with ₱300 cost and ₱50 shipping, so ₱650 when
-- delivered. A return loses ₱50 + ₱50 back = ₱100.
insert into public.orders (id, business_id, external_ref, channel, order_date, payment_method, status, collect_amount_centavos,
  shipping_cost_centavos, packaging_cost_centavos, return_shipping_cost_centavos)
select ('23eeeeee-1111-0000-0000-00000000000' || n)::uuid, :'bid', 'ADS-' || n, 'facebook', d::date, 'prepaid', s::public.order_status, 0, 5000, 0, 5000
from (values (1, '2025-06-01', 'delivered'), (2, '2025-06-02', 'delivered'), (3, '2025-06-03', 'refused'), (4, '2025-06-04', 'shipped'),
             (5, '2025-06-05', 'cancelled'), (6, '2025-06-06', 'delivered'), (7, '2025-06-30', 'delivered'), (8, '2025-07-01', 'delivered')) v (n, d, s);
insert into public.orders (id, business_id, external_ref, order_date, payment_method, status, collect_amount_centavos) values
 ('23eeeeee-1111-0000-0000-000000000009', '23eeeeee-9999-0000-0000-000000000001', 'ADS-1', '2025-06-01', 'prepaid', 'delivered', 0);
insert into public.order_items (business_id, order_id, product_name, quantity, unit_price_centavos, unit_cost_centavos)
select :'bid', ('23eeeeee-1111-0000-0000-00000000000' || n)::uuid, 'Ads Test Cream', 2, 50000, case when n = 2 then 0 else 15000 end
from generate_series(1, 8) n;
insert into public.ad_spend (business_id, spend_date, platform, campaign_name, amount_centavos) values
 (:'bid', '2025-06-01', 'meta', 'Serum Video', 40000), (:'bid', '2025-06-03', 'tiktok', ' serum  VIDEO ', 20000),
 (:'bid', '2025-07-01', 'meta', 'Serum Video', 99999), (:'bid', '2025-06-10', 'meta', 'No Orders Yet', 7000), (:'bid', '2025-06-11', 'meta', null, 3000);

-- Staff save the tags from a file: messy spaces are tidied, the first line with a tag wins, blanks change nothing.
set role authenticated;
set request.jwt.claim.sub = '77777777-7777-7777-7777-777777777777';
do $$ declare b uuid := current_setting('nx.bid')::uuid; begin
  assert public.tag_orders(b, '[{"ref":"ADS-1","row":2},{"ref":"ADS-1","row":4,"campaign":"wrong"},{"ref":"ADS-1","row":3,"campaign":"  Serum   Video "},
    {"ref":"ADS-2","row":5,"campaign":"SERUM VIDEO"},{"ref":"ADS-3","row":6,"campaign":"Serum Video"},{"ref":"ADS-4","row":7,"campaign":"Serum Video"},
    {"ref":"ADS-5","row":8,"campaign":"Serum Video"},{"ref":"ADS-7","row":9,"campaign":"Vlogger Ana"},{"ref":"ADS-8","row":10,"campaign":"Serum Video"},
    {"ref":"NOT-THERE","row":11,"campaign":"Serum Video"}]') = 7, 'seven orders tagged';
  assert (select campaign from public.orders where id = '23eeeeee-1111-0000-0000-000000000001') = 'Serum Video', 'tidied, first tagged line';
  assert public.tag_orders(b, '[{"ref":"ADS-1","row":1,"campaign":" "},{"ref":"ADS-2","row":2,"campaign":"SERUM VIDEO"}]') = 0, 'a blank or the same tag changes nothing';
  assert (select campaign from public.orders where id = '23eeeeee-1111-0000-0000-000000000001') = 'Serum Video', 'a blank never removes a tag';
  assert not exists (select 1 from public.ad_report(b, '2025-06-01', '2025-06-30')), 'staff see no ad results';
  begin
    update public.orders set campaign = repeat('x', 201) where id = '23eeeeee-1111-0000-0000-000000000001';
    assert false, 'a very long tag must fail';
  exception when check_violation then null; end;
end $$;

set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';
do $$ declare b uuid := current_setting('nx.bid')::uuid; r record; rate numeric; begin
  assert (select count(*) from public.ad_report(b, '2025-06-01', '2025-06-30')) = 4, 'four rows: two campaigns with ads, one vlogger, one with no name';
  select * into r from public.ad_report(b, '2025-06-01', '2025-06-30') where lower(campaign) = 'serum video';
  assert r.spend = 60000 and r.last_spend = '2025-06-03', 'both spellings are one campaign, without July, got ' || r.spend;
  assert r.orders = 4 and r.delivered = 2 and r.returned = 1 and r.waiting = 1, 'the cancelled and the July order are left out';
  assert r.done_profit = 65000 + 95000 - 10000, 'two deliveries (one with no cost) minus one return, before ads, got ' || r.done_profit;
  select est_delivery_rate_bps into rate from public.businesses where id = b;
  assert r.waiting_profit = round((65000 * rate - 10000 * (10000 - rate)) / 10000), 'the waiting order is weighted by the delivery rate, got ' || r.waiting_profit;
  assert r.no_cost = 1, 'one order has a product with no cost';
  select * into r from public.ad_report(b, '2025-06-01', '2025-06-30') where campaign = 'Vlogger Ana';
  assert r.spend = 0 and r.last_spend is null and r.orders = 1 and r.done_profit = 65000, 'a tag with no ad spend is listed';
  select * into r from public.ad_report(b, '2025-06-01', '2025-06-30') where campaign = 'No Orders Yet';
  assert r.spend = 7000 and r.orders = 0 and r.done_profit = 0, 'ad spend with no tagged orders is listed';
  select * into r from public.ad_report(b, '2025-06-01', '2025-06-30') limit 1;
  assert r.campaign is null and r.spend = 3000 and r.orders = 1, 'untagged orders and unnamed spend stay apart, and come first';
  -- Nothing is lost or counted twice: all rows together equal the profit page.
  assert (select sum(done_profit + waiting_profit - spend) from public.ad_report(b, '2025-06-01', '2025-06-30'))
       = (select estimated_profit_centavos + expenses_centavos from public.profit_breakdown(b, '2025-06-01', '2025-06-30')), 'adds up to the profit page';
end $$;

-- The partner reads the report but cannot tag; a stranger gets nothing.
set request.jwt.claim.sub = '88888888-8888-8888-8888-888888888888';
do $$ begin
  assert (select count(*) from public.ad_report(current_setting('nx.bid')::uuid, '2025-06-01', '2025-06-30')) = 4, 'partner reads';
  begin
    perform public.tag_orders(current_setting('nx.bid')::uuid, '[{"ref":"ADS-6","row":1,"campaign":"Mine"}]');
    raise exception 'partner tagged an order';
  exception when raise_exception then assert sqlerrm like 'not allowed%', sqlerrm; end;
end $$;
set request.jwt.claim.sub = '99999999-0000-0000-0000-999999999999';
do $$ begin
  assert not exists (select 1 from public.ad_report(current_setting('nx.bid')::uuid, '2025-06-01', '2025-06-30')), 'a stranger sees nothing';
  begin
    perform public.tag_orders(current_setting('nx.bid')::uuid, '[{"ref":"ADS-6","row":1,"campaign":"Mine"}]');
    raise exception 'a stranger tagged an order';
  exception when raise_exception then assert sqlerrm like 'not allowed%', sqlerrm; end;
end $$;
reset role;
do $$ begin
  assert exists (select 1 from public.orders where id = '23eeeeee-1111-0000-0000-000000000009' and external_ref = 'ADS-1' and campaign is null), 'the same order number in another shop is not touched';
  assert not has_function_privilege('anon', 'public.ad_report(uuid,date,date)', 'execute') and not has_function_privilege('anon', 'public.tag_orders(uuid,jsonb)', 'execute'), 'not for visitors';
end $$;

select 'ads analyst checks passed';
