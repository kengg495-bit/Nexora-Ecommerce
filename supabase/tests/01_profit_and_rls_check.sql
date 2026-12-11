\set ON_ERROR_STOP on
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select public.create_business('Shop A') as bid \gset
update public.businesses set collection_fee_bps = 250, est_delivery_rate_bps = 8000, rts_fee_bps = 10000 where id = :'bid';
-- A: COD delivered, fee known, settled, verified
insert into public.orders (id, business_id, order_date, status, shipping_cost_centavos, packaging_cost_centavos, collect_amount_centavos, collection_fee_centavos, settlement_status, settled_amount_centavos, settled_on, data_confidence, verification_source, verified_at)
values ('aaaaaaaa-0000-0000-0000-00000000000a', :'bid', '2026-12-01', 'delivered', 10000, 1000, 59900, 1500, 'settled', 58400, '2026-12-05', 'verified', 'courier remittance report', now());
-- B: COD refused
insert into public.orders (id, business_id, order_date, status, shipping_cost_centavos, packaging_cost_centavos, collect_amount_centavos, return_condition)
values ('aaaaaaaa-0000-0000-0000-00000000000b', :'bid', '2026-12-02', 'refused', 10000, 1000, 59900, 'resellable');
-- C: COD in transit
insert into public.orders (id, business_id, order_date, status, shipping_cost_centavos, packaging_cost_centavos, collect_amount_centavos)
values ('aaaaaaaa-0000-0000-0000-00000000000c', :'bid', '2026-12-03', 'shipped', 10000, 1000, 59900);
-- D: prepaid cancelled
insert into public.orders (id, business_id, order_date, payment_method, status) values ('aaaaaaaa-0000-0000-0000-00000000000d', :'bid', '2026-12-04', 'prepaid', 'cancelled');
insert into public.order_items (business_id, order_id, product_name, quantity, unit_price_centavos, unit_cost_centavos)
select :'bid', id, 'Serum 30ml', 1, 59900, 20000 from public.orders where id::text like 'aaaaaaaa%' and status <> 'cancelled';
insert into public.ad_spend (business_id, spend_date, platform, amount_centavos) values (:'bid', '2026-12-01', 'meta', 15000);
select order_id, status, contribution_centavos, confidence, awaiting_settlement_centavos from public.order_profit order by order_date;
select verified_profit_centavos, estimated_profit_centavos, rts_rate_bps from public.profit_summary(:'bid', '2026-12-01', '2026-12-31');
select payment_method, collected_by, settlement_status from public.orders order by order_date;
-- More payment terms, dated January so the December example stays the same
insert into public.orders (id, business_id, order_date, payment_method, status, shipping_cost_centavos, packaging_cost_centavos, collect_amount_centavos) values
 ('bbbbbbbb-0000-0000-0000-00000000000e', :'bid', '2027-01-01', 'cod', 'delivered', 10000, 1000, 59900),            -- E COD delivered, not remitted
 ('bbbbbbbb-0000-0000-0000-00000000000f', :'bid', '2027-01-02', 'cop', 'unclaimed', 10000, 1000, 59900),            -- F COP never picked up
 ('bbbbbbbb-0000-0000-0000-000000000010', :'bid', '2027-01-03', 'marketplace', 'delivered', 0, 1000, 59900);        -- H marketplace payout pending
insert into public.orders (id, business_id, order_date, payment_method, collected_by, status, collect_amount_centavos) values
 ('bbbbbbbb-0000-0000-0000-000000000011', :'bid', '2027-01-04', 'cop', 'seller', 'delivered', 59900);              -- G COP at own store
insert into public.orders (id, business_id, order_date, payment_method, payment_due_date, status, collect_amount_centavos) values
 ('bbbbbbbb-0000-0000-0000-000000000012', :'bid', '2027-01-05', 'credit_terms', '2026-12-01', 'delivered', 59900);  -- I credit terms, overdue
insert into public.order_items (business_id, order_id, product_name, quantity, unit_price_centavos, unit_cost_centavos)
select :'bid', id, 'Serum 30ml', 1, 59900, 20000 from public.orders where id::text like 'bbbbbbbb%';
select o.payment_method, o.collected_by, o.settlement_status, p.status, p.collection_fee_centavos, p.contribution_centavos, p.awaiting_settlement_centavos, p.overdue_centavos
from public.order_profit p join public.orders o on o.id = p.order_id where o.order_date >= '2027-01-01' order by o.order_date;
select rts_count, awaiting_settlement_centavos, overdue_centavos from public.profit_summary(:'bid', '2027-01-01', '2027-01-31');
-- switching a prepaid order to COD reopens settlement and sets the courier as collector
update public.orders set payment_method = 'cod' where id = 'aaaaaaaa-0000-0000-0000-00000000000d';
select collected_by, settlement_status from public.orders where id = 'aaaaaaaa-0000-0000-0000-00000000000d';
-- a full-row update that keeps COP keeps the manual 'seller' collector
update public.orders set payment_method = 'cop', city = 'Cebu' where id = 'bbbbbbbb-0000-0000-0000-000000000011';
select collected_by from public.orders where id = 'bbbbbbbb-0000-0000-0000-000000000011';
\set ON_ERROR_STOP off
insert into public.orders (business_id, order_date, payment_method, collect_amount_centavos) values (:'bid', '2027-01-06', 'prepaid', 100);
insert into public.orders (business_id, order_date, payment_method) values (:'bid', '2027-01-06', 'credit_terms');
update public.orders set data_confidence='verified' where id='bbbbbbbb-0000-0000-0000-00000000000e';
-- User B sees nothing of A
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select public.create_business('Shop B') as bidb \gset
select (select count(*) from public.orders) as b_orders, (select count(*) from public.order_profit) as b_profit_rows,
       (select verified_profit_centavos from public.profit_summary(:'bid', '2026-12-01', '2026-12-31')) as b_summary_of_a;
insert into public.orders (business_id, order_date) values (:'bid', '2026-12-05');
insert into public.businesses (name, created_by) values ('sneaky', '22222222-2222-2222-2222-222222222222');
reset request.jwt.claim.sub; set role anon;
select count(*) from public.orders;
