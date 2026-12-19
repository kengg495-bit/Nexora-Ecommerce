-- Phase 4 checks: stock moves with the orders, counts are recorded, and nobody types a stock number by hand.
-- Run after 06 (reuses Sun Skin: owner 6666…, staff 7777…, partner 8888…). Fake data only.
\set ON_ERROR_STOP on
select id as bid from public.businesses where name = 'Sun Skin' \gset
set nx.bid = :'bid';
set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';

insert into public.products (id, business_id, sku, name, selling_price_centavos) values
 ('dddddddd-0000-0000-0000-000000000001', :'bid', 'STK-GEL', 'Stock Test Gel', 25000),
 ('dddddddd-0000-0000-0000-000000000002', :'bid', 'STK-NEW', 'Stock Never Counted', 25000);
insert into public.orders (id, business_id, external_ref, order_date, payment_method, status, collect_amount_centavos) values
 ('dddddddd-1111-0000-0000-000000000001', :'bid', 'STK-1', current_date, 'cod', 'confirmed', 50000),
 ('dddddddd-1111-0000-0000-000000000002', :'bid', 'STK-2', current_date, 'cod', 'pending', 25000);
insert into public.order_items (business_id, order_id, product_id, product_name, quantity, unit_price_centavos) values
 (:'bid', 'dddddddd-1111-0000-0000-000000000001', 'dddddddd-0000-0000-0000-000000000001', 'Stock Test Gel', 2, 25000),
 (:'bid', 'dddddddd-1111-0000-0000-000000000001', 'dddddddd-0000-0000-0000-000000000002', 'Stock Never Counted', 1, 25000),
 (:'bid', 'dddddddd-1111-0000-0000-000000000002', 'dddddddd-0000-0000-0000-000000000001', 'Stock Test Gel', 1, 25000);

set role authenticated;

-- Staff count, receive and adjust.
set request.jwt.claim.sub = '77777777-7777-7777-7777-777777777777';
do $$ declare b uuid := current_setting('nx.bid')::uuid; r jsonb; begin
  begin
    perform public.record_stock(b, 'dddddddd-0000-0000-0000-000000000001', 'received', 5);
    assert false, 'receiving before the first count must fail';
  exception when raise_exception then null; end;
  r := public.record_stock(b, 'dddddddd-0000-0000-0000-000000000001', 'count', 10);
  assert (r ->> 'first_count')::boolean and (r ->> 'after')::int = 10, 'first count starts tracking at 10';
  assert (select stock_on_hand from public.products where id = 'dddddddd-0000-0000-0000-000000000001') = 10, 'on hand 10';
  r := public.record_stock(b, 'dddddddd-0000-0000-0000-000000000001', 'received', 5);
  assert (r ->> 'after')::int = 15, 'received 5';
  begin
    perform public.record_stock(b, 'dddddddd-0000-0000-0000-000000000001', 'adjust', -1, '');
    assert false, 'an adjustment needs a reason';
  exception when raise_exception then null; end;
  r := public.record_stock(b, 'dddddddd-0000-0000-0000-000000000001', 'adjust', -1, 'damaged in storage');
  assert (r ->> 'after')::int = 14, 'one damaged';
  r := public.record_stock(b, 'dddddddd-0000-0000-0000-000000000001', 'count', 12);
  assert (r ->> 'change')::int = -2 and (r ->> 'after')::int = 12, 'recount: 2 missing';
end $$;

-- Nobody types a stock number directly, even with the right to edit products.
do $$ begin
  begin
    update public.products set stock_on_hand = 999 where id = 'dddddddd-0000-0000-0000-000000000001';
    assert false, 'direct stock edit must fail';
  exception when raise_exception then null; end;
  begin
    update public.products set stock_tracked = true where id = 'dddddddd-0000-0000-0000-000000000002';
    assert false, 'switching tracking on by hand must fail';
  exception when raise_exception then null; end;
  update public.products set low_stock_at = 3 where id = 'dddddddd-0000-0000-0000-000000000001';
  assert (select low_stock_at from public.products where id = 'dddddddd-0000-0000-0000-000000000001') = 3, 'the alert level can be edited';
end $$;

-- Shipping takes items out (only tracked products), once; a good return and a cancel put them back.
do $$ begin
  update public.orders set status = 'shipped' where id = 'dddddddd-1111-0000-0000-000000000001';
  assert (select stock_on_hand from public.products where id = 'dddddddd-0000-0000-0000-000000000001') = 10, 'shipped 2 → 10';
  assert (select stock_on_hand from public.products where id = 'dddddddd-0000-0000-0000-000000000002') = 0, 'untracked product unchanged';
  update public.orders set status = 'delivered' where id = 'dddddddd-1111-0000-0000-000000000001';
  assert (select stock_on_hand from public.products where id = 'dddddddd-0000-0000-0000-000000000001') = 10, 'delivered does not take out again';
  update public.orders set status = 'refused' where id = 'dddddddd-1111-0000-0000-000000000001';
  update public.orders set return_condition = 'damaged' where id = 'dddddddd-1111-0000-0000-000000000001';
  assert (select stock_on_hand from public.products where id = 'dddddddd-0000-0000-0000-000000000001') = 10, 'a damaged return does not go back on the shelf';
  update public.orders set return_condition = 'resellable' where id = 'dddddddd-1111-0000-0000-000000000001';
  assert (select stock_on_hand from public.products where id = 'dddddddd-0000-0000-0000-000000000001') = 12, 'a good return puts 2 back';
  -- Marked OK by mistake, then damaged: the 2 come off again; then OK again: back once more.
  update public.orders set return_condition = 'damaged' where id = 'dddddddd-1111-0000-0000-000000000001';
  assert (select stock_on_hand from public.products where id = 'dddddddd-0000-0000-0000-000000000001') = 10, 'undoing a good return takes the 2 out again';
  update public.orders set return_condition = 'resellable' where id = 'dddddddd-1111-0000-0000-000000000001';
  assert (select stock_on_hand from public.products where id = 'dddddddd-0000-0000-0000-000000000001') = 12, 'and back again';
  -- A pending order that is cancelled never left: nothing changes.
  update public.orders set status = 'cancelled' where id = 'dddddddd-1111-0000-0000-000000000002';
  assert (select stock_on_hand from public.products where id = 'dddddddd-0000-0000-0000-000000000001') = 12, 'cancel before shipping changes nothing';
  -- An order that left and is then cancelled comes back once.
  update public.orders set status = 'confirmed' where id = 'dddddddd-1111-0000-0000-000000000002';
  update public.orders set status = 'shipped' where id = 'dddddddd-1111-0000-0000-000000000002';
  assert (select stock_on_hand from public.products where id = 'dddddddd-0000-0000-0000-000000000001') = 11, 'shipped 1 → 11';
  update public.orders set status = 'cancelled' where id = 'dddddddd-1111-0000-0000-000000000002';
  assert (select stock_on_hand from public.products where id = 'dddddddd-0000-0000-0000-000000000001') = 12, 'cancelled after leaving → back to 12';
end $$;

-- An upload of orders already delivered: new ones take stock out, ones from before the first count do not.
-- (Order dates are Manila dates, like real orders; CI runs in UTC.)
reset role;
insert into public.orders (id, business_id, external_ref, order_date, payment_method, status, collect_amount_centavos) values
 ('dddddddd-1111-0000-0000-000000000003', :'bid', 'STK-3', (now() at time zone 'Asia/Manila')::date, 'marketplace', 'delivered', 75000),
 ('dddddddd-1111-0000-0000-000000000004', :'bid', 'STK-4', current_date - 30, 'marketplace', 'delivered', 100000);
insert into public.order_items (business_id, order_id, product_id, product_name, quantity, unit_price_centavos) values
 (:'bid', 'dddddddd-1111-0000-0000-000000000003', 'dddddddd-0000-0000-0000-000000000001', 'Stock Test Gel', 3, 25000),
 (:'bid', 'dddddddd-1111-0000-0000-000000000004', 'dddddddd-0000-0000-0000-000000000001', 'Stock Test Gel', 4, 25000);
set role authenticated;
set request.jwt.claim.sub = '77777777-7777-7777-7777-777777777777';
do $$ begin
  assert (select stock_on_hand from public.products where id = 'dddddddd-0000-0000-0000-000000000001') = 9, 'uploaded delivered order takes 3; the old one is ignored';
  assert (select count(*) from public.stock_moves where product_id = 'dddddddd-0000-0000-0000-000000000001') = 11, 'every change is logged';
end $$;

-- Staff cannot write the log directly; the partner can look but not count.
do $$ begin
  begin
    insert into public.stock_moves (business_id, product_id, change, on_hand, reason)
    values (current_setting('nx.bid')::uuid, 'dddddddd-0000-0000-0000-000000000001', 100, 100, 'adjust');
    assert false, 'direct insert into the log must fail';
  exception when insufficient_privilege then null; end;
end $$;
set request.jwt.claim.sub = '88888888-8888-8888-8888-888888888888';
do $$ begin
  assert (select count(*) from public.stock_moves where product_id = 'dddddddd-0000-0000-0000-000000000001') = 11, 'partner sees the log';
  begin
    perform public.record_stock(current_setting('nx.bid')::uuid, 'dddddddd-0000-0000-0000-000000000001', 'count', 50);
    assert false, 'partner cannot count';
  exception when raise_exception then null; end;
end $$;

reset role;
select 'stock checks passed';
