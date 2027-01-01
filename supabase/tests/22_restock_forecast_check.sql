-- Restock Forecast checks: the counts are right, other shops see nothing, and the daily snapshot saves once.
-- Run after 21 (reuses Sun Skin: owner 6666…, staff 7777…, partner 8888…). Fake data only.
\set ON_ERROR_STOP on
select id as bid from public.businesses where name = 'Sun Skin' \gset
set nx.bid = :'bid';
select (now() at time zone 'Asia/Manila')::date as today \gset
set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';

insert into public.products (id, business_id, sku, name, selling_price_centavos) values
 ('22eeeeee-0000-0000-0000-000000000001', :'bid', 'RST-GEL', 'Restock Test Gel', 25000),
 ('22eeeeee-0000-0000-0000-000000000002', :'bid', 'RST-NEW', 'Restock Never Counted', 25000),
 ('22eeeeee-0000-0000-0000-000000000003', :'bid', 'RST-OLD', 'Restock No Sales', 25000);
-- Before the first count, so the old orders do not move the stock.
insert into public.orders (id, business_id, external_ref, order_date, payment_method, status, collect_amount_centavos) values
 ('22eeeeee-1111-0000-0000-000000000001', :'bid', 'RST-1', :'today'::date - 31, 'cod', 'delivered', 100), -- a day too old
 ('22eeeeee-1111-0000-0000-000000000002', :'bid', 'RST-2', :'today'::date - 20, 'cod', 'delivered', 100),
 ('22eeeeee-1111-0000-0000-000000000003', :'bid', 'RST-3', :'today'::date - 18, 'cod', 'refused', 100),   -- came back OK
 ('22eeeeee-1111-0000-0000-000000000004', :'bid', 'RST-4', :'today'::date - 17, 'cod', 'refused', 100),   -- came back damaged
 ('22eeeeee-1111-0000-0000-000000000005', :'bid', 'RST-5', :'today'::date - 16, 'cod', 'pending', 100),   -- forgotten: sold, not reserved
 ('22eeeeee-1111-0000-0000-000000000006', :'bid', 'RST-6', :'today'::date - 1,  'cod', 'confirmed', 100), -- waiting to ship
 ('22eeeeee-1111-0000-0000-000000000007', :'bid', 'RST-7', :'today'::date,      'cod', 'pending', 100),   -- today: reserved, not sold yet
 ('22eeeeee-1111-0000-0000-000000000008', :'bid', 'RST-8', :'today'::date - 2,  'cod', 'cancelled', 100);
update public.orders set return_condition = 'resellable' where id = '22eeeeee-1111-0000-0000-000000000003';
update public.orders set return_condition = 'damaged' where id = '22eeeeee-1111-0000-0000-000000000004';
insert into public.order_items (business_id, order_id, product_id, product_name, quantity, unit_price_centavos)
select :'bid', ('22eeeeee-1111-0000-0000-00000000000' || n)::uuid, '22eeeeee-0000-0000-0000-000000000001', 'Restock Test Gel', q, 25000
from (values (1, 100), (2, 10), (3, 3), (4, 2), (5, 4), (6, 5), (7, 1), (8, 50)) v (n, q);

set role authenticated;
do $$ declare b uuid := current_setting('nx.bid')::uuid; r record; begin
  perform public.record_stock(b, '22eeeeee-0000-0000-0000-000000000001', 'count', 40);
  perform public.record_stock(b, '22eeeeee-0000-0000-0000-000000000003', 'count', 7);
  select * into r from public.restock_numbers(b) where product_id = '22eeeeee-0000-0000-0000-000000000001';
  assert r.on_hand = 40, 'on hand';
  assert r.sold = 24, 'sold: 10 + 3 + 2 + 4 + 5, without the cancelled, the too old and today''s, got ' || r.sold;
  assert r.back = 3, 'only the return that can be sold again';
  assert r.reserved = 6, 'waiting to ship: 5 + 1, not the forgotten one, got ' || r.reserved;
  assert r.days = 20, 'days since the first sale in the window, got ' || r.days;
  assert r.supplier_days is null and r.keep_days = 30, 'settings start empty and at 30';
  select * into r from public.restock_numbers(b) where product_id = '22eeeeee-0000-0000-0000-000000000003';
  assert r.on_hand = 7 and r.sold = 0 and r.back = 0 and r.reserved = 0 and r.days = 0, 'a counted product with no sales is listed with zeros';
  assert not exists (select 1 from public.restock_numbers(b) where product_id = '22eeeeee-0000-0000-0000-000000000002'), 'a product never counted is left out';
  update public.products set supplier_days = 15, restock_keep_days = 45 where id = '22eeeeee-0000-0000-0000-000000000001';
  select * into r from public.restock_numbers(b) where product_id = '22eeeeee-0000-0000-0000-000000000001';
  assert r.supplier_days = 15 and r.keep_days = 45, 'settings are saved';
  begin
    update public.products set supplier_days = 366 where id = '22eeeeee-0000-0000-0000-000000000001';
    assert false, 'more than a year must fail';
  exception when check_violation then null; end;
end $$;

-- The partner reads the counts but cannot change the settings; a stranger sees nothing.
set request.jwt.claim.sub = '88888888-8888-8888-8888-888888888888';
do $$ begin
  assert (select count(*) from public.restock_numbers(current_setting('nx.bid')::uuid) where name like 'Restock%') = 2, 'partner reads';
  update public.products set supplier_days = 1 where id = '22eeeeee-0000-0000-0000-000000000001';
  assert (select supplier_days from public.products where id = '22eeeeee-0000-0000-0000-000000000001') = 15, 'partner changes nothing';
end $$;
set request.jwt.claim.sub = '99999999-0000-0000-0000-999999999999';
do $$ begin
  assert (select count(*) from public.restock_numbers(current_setting('nx.bid')::uuid)) = 0, 'a stranger sees nothing';
  begin
    perform public.save_restock_snapshots();
    assert false, 'people cannot run the daily job';
  exception when insufficient_privilege then null; end;
  begin
    perform 1 from public.restock_snapshots;
    assert false, 'people cannot read the snapshots';
  exception when insufficient_privilege then null; end;
end $$;

-- The daily job saves each product once a day, with the same counts.
reset role;
do $$ declare r record; begin
  assert public.save_restock_snapshots() >= 2, 'the first run saves';
  assert public.save_restock_snapshots() = 0, 'a second run on the same day saves nothing';
  select * into r from public.restock_snapshots where product_id = '22eeeeee-0000-0000-0000-000000000001';
  assert r.sold = 24 and r.back = 3 and r.reserved = 6 and r.days = 20 and r.on_hand = 40 and r.supplier_days = 15 and r.keep_days = 45, 'same counts as the page';
  assert r.business_id = current_setting('nx.bid')::uuid and r.made_on = (now() at time zone 'Asia/Manila')::date, 'right shop, Manila date';
  assert not exists (select 1 from public.restock_snapshots s join public.products p on p.id = s.product_id where p.business_id <> s.business_id), 'never mixed between shops';
end $$;
set role service_role;
select count(*) > 0 as service_role_reads from public.restock_snapshots;
reset role;

select 'restock forecast checks passed';
