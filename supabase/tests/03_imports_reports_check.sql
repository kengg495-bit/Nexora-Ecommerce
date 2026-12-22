-- Phase 2 checks: imports, costs hidden from staff, settlement reports, profit reports.
-- Run after 00 (stub), all migrations, 01 and 02. Each check raises an error if it fails.
-- Expected numbers are worked out by hand in the comments.
\set ON_ERROR_STOP on

insert into auth.users (id, email, raw_user_meta_data) values
  ('66666666-6666-6666-6666-666666666666', 'owner@sun.ph',   '{"full_name":"Ana Owner"}'),
  ('77777777-7777-7777-7777-777777777777', 'staff@sun.ph',   '{"full_name":"Ben Staff"}'),
  ('88888888-8888-8888-8888-888888888888', 'partner@sun.ph', '{"full_name":"Cora Partner"}');

set role authenticated;
set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';
select public.create_business('Sun Skin') as bid \gset
set nx.bid = :'bid';
insert into public.business_members (business_id, user_id, role) values
  (:'bid', '77777777-7777-7777-7777-777777777777', 'staff'),
  (:'bid', '88888888-8888-8888-8888-888888888888', 'partner');
-- Estimate rules: courier COD fee 2.5%, 80% of open orders get delivered, return shipping = 100% of forward.
update public.businesses set collection_fee_bps = 250, est_delivery_rate_bps = 8000, rts_fee_bps = 10000 where id = :'bid';

-- Owner imports products; Kojic Soap has no cost yet.
do $$ declare r jsonb; begin
  r := public.import_products(current_setting('nx.bid')::uuid, '[
    {"row":1,"sku":"SER-01","name":"Glow Serum","price":59900,"cost":15000},
    {"row":2,"sku":"SOAP-01","name":"Kojic Soap","price":19900}]');
  assert (r ->> 'created')::int = 2 and jsonb_array_length(r -> 'errors') = 0, 'owner imports 2 products: ' || r;
end $$;

-- Staff imports orders. Costs come from the products; staff never send or see them.
set request.jwt.claim.sub = '77777777-7777-7777-7777-777777777777';
insert into public.data_imports (business_id, kind, file_name) values (:'bid', 'orders', 'orders.csv') returning id as imp \gset
set nx.imp = :'imp';
do $$ declare r jsonb; begin
  r := public.import_orders(current_setting('nx.bid')::uuid, current_setting('nx.imp')::uuid, '[
    {"row":1,"ref":"SH-1001","date":"2026-12-01","status":"delivered","payment":"marketplace","channel":"shopee","sku":"SER-01","product":"Glow Serum","qty":1,"unit_price":59900,"platform_fee":6000},
    {"row":2,"ref":"FB-2001","date":"2026-12-02","status":"delivered","payment":"cod","channel":"facebook","sku":"SER-01","product":"Glow Serum","qty":1,"unit_price":59900,"shipping_fee_charged":5000,"shipping_cost":8000},
    {"row":3,"ref":"FB-2001","date":"2026-12-02","status":"delivered","payment":"cod","channel":"facebook","sku":"SOAP-01","product":"Kojic Soap","qty":2,"unit_price":19900},
    {"row":4,"ref":"FB-2002","date":"2026-12-03","status":"refused","payment":"cod","channel":"facebook","sku":"SOAP-01","product":"Kojic Soap","qty":1,"unit_price":19900,"shipping_cost":8000},
    {"row":5,"ref":"FB-2003","date":"2026-12-08","status":"shipped","payment":"cod","channel":"facebook","product":"Mystery Item","qty":1,"unit_price":30000,"shipping_cost":8000},
    {"row":6,"ref":"FB-2004","date":"2026-12-09","status":"pending","payment":"cod","channel":"facebook","product":"","qty":1,"unit_price":100}]');
  assert (r ->> 'orders_created')::int = 4, 'four orders saved: ' || r;
  assert (r ->> 'lines')::int = 5, 'five lines saved: ' || r;
  assert (r ->> 'products_created')::int = 1, 'Mystery Item created as a new product: ' || r;
  assert jsonb_array_length(r -> 'errors') = 1 and (r -> 'errors' -> 0 ->> 'row')::int = 6, 'the bad order is reported by row: ' || r;
  assert (select count(*) from public.orders where external_ref = 'FB-2004') = 0, 'the bad order is not half-saved';
end $$;

-- Staff: costs and profit stay hidden.
do $$ declare n int; begin
  begin
    perform unit_cost_centavos from public.products;
    raise exception 'staff read a cost';
  exception when insufficient_privilege then null; end;
  begin
    perform unit_cost_centavos from public.order_items;
    raise exception 'staff read an order cost';
  exception when insufficient_privilege then null; end;
  assert (select count(*) from public.products) = 3, 'staff still see the product list';
  assert (select count(*) from public.order_profit) = 0, 'staff see no order profit';
  assert (select count(*) from public.products_with_costs(current_setting('nx.bid')::uuid)) = 0, 'staff get no costs';
  assert (select delivered_revenue_centavos from public.profit_breakdown(current_setting('nx.bid')::uuid, '2026-12-01', '2026-12-31')) = 0, 'staff get an empty breakdown';
  assert (select count(*) from public.profit_by_week(current_setting('nx.bid')::uuid, '2026-12-01', '2026-12-31')) = 0, 'staff get no weekly profit';
  assert (select count(*) from public.profit_by_product(current_setting('nx.bid')::uuid, '2026-12-01', '2026-12-31')) = 0, 'staff get no product profit';
  begin
    update public.products set unit_cost_centavos = 1 where sku = 'SOAP-01';
    raise exception 'staff changed a cost';
  exception when raise_exception then
    if sqlerrm = 'staff changed a cost' then raise; end if;
  end;
  assert jsonb_array_length(public.import_products(current_setting('nx.bid')::uuid,
    '[{"row":1,"sku":"SOAP-01","name":"Kojic Soap","cost":1}]') -> 'errors') = 1, 'staff cannot set a cost by import';
  begin
    perform public.import_ad_spend(current_setting('nx.bid')::uuid, null, 'x', '[]');
    raise exception 'staff imported ad spend';
  exception when raise_exception then
    if sqlerrm = 'staff imported ad spend' then raise; end if;
  end;
end $$;

-- Owner: sets the soap cost later; past soap lines with no cost take it (O2 and O3).
set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';
update public.products set unit_cost_centavos = 5000 where sku = 'SOAP-01';
-- Owner uploads the products file again after the orders (products already exist): costs update, no errors.
do $$ declare r jsonb; begin
  r := public.import_products(current_setting('nx.bid')::uuid, '[
    {"row":1,"sku":"SER-01","name":"Glow Serum","price":59900,"cost":15000},
    {"row":2,"sku":"SOAP-01","name":"Kojic Soap","price":19900,"cost":5000}]');
  assert (r ->> 'updated')::int = 2 and jsonb_array_length(r -> 'errors') = 0, 'owner re-imports costs for existing products: ' || r;
end $$;
insert into public.expenses (business_id, expense_date, category, amount_centavos) values (:'bid', '2026-12-05', 'packaging', 100000);
do $$ declare r jsonb; begin
  r := public.import_ad_spend(current_setting('nx.bid')::uuid, null, 'Meta export', '[{"row":1,"date":"2026-12-01","platform":"meta","campaign":"Serum Dec","amount":50000}]');
  r := public.import_ad_spend(current_setting('nx.bid')::uuid, null, 'Meta export', '[{"row":1,"date":"2026-12-01","platform":"meta","campaign":"Serum Dec","amount":60000}]');
  assert (r ->> 'updated')::int = 1, 'same day and campaign replaces, not doubles';
  assert (select sum(amount_centavos) from public.ad_spend) = 60000, 'ad spend counted once';
end $$;

-- Hand-worked profit per order:
--  SH-1001 delivered, Shopee: 59900 - cost 15000 - platform fee 6000                     = 38900
--  FB-2001 delivered, COD:   revenue 59900 + 2x19900 + shipping charged 5000 = 104700
--                            - cost 15000 + 2x5000 - shipping 8000 - COD fee 2.5% (2617.5 -> 2618) = 69082
--  FB-2002 refused:          -(shipping 8000 + return shipping 8000), goods came back     = -16000
--  FB-2003 shipped:          if delivered 30000 - 0 - 8000 - 750 = 21250; if RTS -16000;
--                            80% / 20% -> (21250 x 0.8) + (-16000 x 0.2)                  = 13800
do $$ declare b record; begin
  select * into b from public.profit_breakdown(current_setting('nx.bid')::uuid, '2026-12-01', '2026-12-31');
  assert b.delivered_revenue_centavos = 164600, 'delivered revenue ' || b.delivered_revenue_centavos;
  assert b.delivered_cogs_centavos = 40000, 'delivered cost of goods ' || b.delivered_cogs_centavos;
  assert b.delivered_shipping_centavos = 8000, 'delivered shipping ' || b.delivered_shipping_centavos;
  assert b.delivered_fees_centavos = 8618, 'delivered fees ' || b.delivered_fees_centavos;
  assert b.delivered_profit_centavos = 107982, 'delivered profit ' || b.delivered_profit_centavos;
  assert b.rts_loss_centavos = -16000, 'RTS loss ' || b.rts_loss_centavos;
  assert b.open_expected_centavos = 13800, 'open orders expected ' || b.open_expected_centavos;
  assert b.ad_spend_centavos = 60000 and b.expenses_centavos = 100000, 'ads and expenses';
  assert b.estimated_profit_centavos = 107982 - 16000 + 13800 - 60000 - 100000, 'estimated profit ' || b.estimated_profit_centavos;
  assert b.products_missing_cost = 1, 'Mystery Item has no cost';
  assert b.estimated_profit_centavos = (select estimated_profit_centavos from public.profit_summary(current_setting('nx.bid')::uuid, '2026-12-01', '2026-12-31')),
    'breakdown and summary agree';
end $$;

-- Re-importing the same file changes nothing (no duplicate orders, same profit).
set request.jwt.claim.sub = '77777777-7777-7777-7777-777777777777';
do $$ declare r jsonb; begin
  r := public.import_orders(current_setting('nx.bid')::uuid, current_setting('nx.imp')::uuid, '[
    {"row":1,"ref":"SH-1001","date":"2026-12-01","status":"delivered","payment":"marketplace","channel":"shopee","sku":"SER-01","product":"Glow Serum","qty":1,"unit_price":59900,"platform_fee":6000},
    {"row":2,"ref":"FB-2001","date":"2026-12-02","status":"delivered","payment":"cod","channel":"facebook","sku":"SER-01","product":"Glow Serum","qty":1,"unit_price":59900,"shipping_fee_charged":5000,"shipping_cost":8000},
    {"row":3,"ref":"FB-2001","date":"2026-12-02","status":"delivered","payment":"cod","channel":"facebook","sku":"SOAP-01","product":"Kojic Soap","qty":2,"unit_price":19900},
    {"row":4,"ref":"FB-2002","date":"2026-12-03","status":"refused","payment":"cod","channel":"facebook","sku":"SOAP-01","product":"Kojic Soap","qty":1,"unit_price":19900,"shipping_cost":8000},
    {"row":5,"ref":"FB-2003","date":"2026-12-08","status":"shipped","payment":"cod","channel":"facebook","product":"Mystery Item","qty":1,"unit_price":30000,"shipping_cost":8000}]');
  assert (r ->> 'orders_updated')::int = 4 and (r ->> 'orders_created')::int = 0 and (r ->> 'products_created')::int = 0, 're-import updates: ' || r;
  assert (select count(*) from public.orders) = 4 and (select count(*) from public.order_items) = 5, 'no duplicates';
end $$;

-- Staff upload the courier remittance report: FB-2001 remitted with the real fee; FB-2002 real return fee.
insert into public.data_imports (business_id, kind, file_name) values (:'bid', 'settlement', 'remit.csv') returning id as imp2 \gset
set nx.imp2 = :'imp2';
do $$ declare r jsonb; begin
  r := public.apply_settlement_report(current_setting('nx.bid')::uuid, current_setting('nx.imp2')::uuid, 'J&T remittance 2026-12-10', '[
    {"row":1,"ref":"FB-2001","status":"delivered","collection_fee":2500,"settled_amount":102200,"settled_on":"2026-12-10"},
    {"row":2,"ref":"TRK-NOPE"},
    {"row":3,"ref":"FB-2002","return_shipping":6000}]');
  assert (r ->> 'matched')::int = 2 and (r ->> 'settled')::int = 1, 'two matched, one settled: ' || r;
  assert jsonb_array_length(r -> 'errors') = 1 and (r -> 'errors' -> 0 ->> 'row')::int = 2, 'unknown order reported: ' || r;
end $$;

-- Owner after the report:
--  FB-2001 = 104700 - 25000 - 8000 - real fee 2500 = 69200, now VERIFIED (delivered, real fee, remitted)
--  FB-2002 = -(8000 + real return 6000) = -14000, still estimated (condition of the returned goods unknown)
set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';
do $$ declare s record; begin
  select * into s from public.profit_summary(current_setting('nx.bid')::uuid, '2026-12-01', '2026-12-31');
  assert s.verified_profit_centavos = 69200 - 60000 - 100000, 'verified profit ' || s.verified_profit_centavos;
  assert s.estimated_profit_centavos = 38900 + 69200 - 14000 + 13800 - 60000 - 100000, 'estimated profit ' || s.estimated_profit_centavos;
  assert s.awaiting_settlement_centavos = 53900, 'only the Shopee payout (59900 - 6000) is still owed: ' || s.awaiting_settlement_centavos;
  assert s.rts_rate_bps = 3333, 'RTS rate 1 of 3 finished orders: ' || s.rts_rate_bps;
end $$;

-- Weeks start Monday: Nov 30 week has SH-1001, FB-2001, FB-2002, ads and the expense; Dec 7 week has FB-2003.
do $$ declare w record; n int; begin
  select count(*) into n from public.profit_by_week(current_setting('nx.bid')::uuid, '2026-12-01', '2026-12-31');
  assert n = 5, 'five weeks touch December: ' || n;
  select * into w from public.profit_by_week(current_setting('nx.bid')::uuid, '2026-12-01', '2026-12-31') limit 1;
  assert w.week_start = '2026-11-30' and w.orders_count = 3 and w.orders_profit_centavos = 38900 + 69200 - 14000, 'week 1 orders: ' || w::text;
  assert w.estimated_profit_centavos = 94100 - 60000 - 100000, 'week 1 after ads and expenses: ' || w::text;
  assert w.verified_orders_centavos = 69200, 'week 1 verified: ' || w::text;
  select * into w from public.profit_by_week(current_setting('nx.bid')::uuid, '2026-12-01', '2026-12-31') offset 1 limit 1;
  assert w.week_start = '2026-12-07' and w.orders_profit_centavos = 13800, 'week 2: ' || w::text;
end $$;

-- Per product: FB-2001 profit 69200 is shared by line value (serum 59900, soap 39800 of 99700):
--   serum 69200 x 59900/99700 = 41575.5 -> 41576;  soap 69200 x 39800/99700 = 27624.5 -> 27624 (rounded per line)
do $$ declare p record; begin
  select * into p from public.profit_by_product(current_setting('nx.bid')::uuid, '2026-12-01', '2026-12-31') where product_name = 'Glow Serum';
  assert p.profit_centavos = 38900 + 41576 and p.units_delivered = 2 and p.rts_orders = 0, 'serum: ' || p::text;
  select * into p from public.profit_by_product(current_setting('nx.bid')::uuid, '2026-12-01', '2026-12-31') where product_name = 'Kojic Soap';
  assert p.profit_centavos = 27624 - 14000 and p.units_delivered = 2 and p.rts_orders = 1, 'soap: ' || p::text;
  select * into p from public.profit_by_product(current_setting('nx.bid')::uuid, '2026-12-01', '2026-12-31') where product_name = 'Mystery Item';
  assert p.profit_centavos = 13800 and p.missing_cost, 'mystery item: ' || p::text;
end $$;

-- Partner reads every number but changes nothing.
set request.jwt.claim.sub = '88888888-8888-8888-8888-888888888888';
do $$ begin
  assert (select count(*) from public.order_profit) = 4, 'partner sees profit';
  assert (select count(*) from public.ad_spend) = 1, 'partner sees ad spend';
  begin
    perform public.import_orders(current_setting('nx.bid')::uuid, null, '[]');
    raise exception 'partner imported';
  exception when raise_exception then
    if sqlerrm = 'partner imported' then raise; end if;
  end;
end $$;

-- A stranger from another business sees none of it.
set request.jwt.claim.sub = '55555555-5555-5555-5555-555555555555';
do $$ begin
  assert (select count(*) from public.order_profit) = 0, 'stranger sees no profit';
  assert (select count(*) from public.profit_by_product(current_setting('nx.bid')::uuid, '2026-12-01', '2026-12-31')) = 0, 'stranger gets no products';
end $$;

reset role;
select 'phase 2 checks passed';
