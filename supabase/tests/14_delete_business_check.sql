-- Fix check: the owner can delete a business that has uploads, products and orders.
-- Run after 13 (reuses owner 6666… and staff 7777…). Fake data only.
\set ON_ERROR_STOP on
set role authenticated;
set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';
select public.create_business('Delete Me Shop') as dbid \gset
reset role;
set nx.dbid = :'dbid';

insert into public.data_imports (id, business_id, kind, file_name)
values ('f0f0f0f0-1400-0000-0000-000000000001', :'dbid', 'orders', 'orders.csv');
insert into public.products (id, business_id, sku, name, selling_price_centavos)
values ('f0f0f0f0-1400-0000-0000-000000000002', :'dbid', 'DEL-1', 'Delete Me Serum', 59900);
insert into public.orders (id, business_id, external_ref, order_date, payment_method, status, collect_amount_centavos, import_id)
values ('f0f0f0f0-1400-0000-0000-000000000003', :'dbid', 'DEL-ORDER-1', current_date - 2, 'cod', 'delivered', 59900,
        'f0f0f0f0-1400-0000-0000-000000000001');
insert into public.order_items (business_id, order_id, product_id, product_name, quantity, unit_price_centavos)
values (:'dbid', 'f0f0f0f0-1400-0000-0000-000000000003', 'f0f0f0f0-1400-0000-0000-000000000002', 'Delete Me Serum', 1, 59900);

-- A product that an order still uses still cannot be deleted on its own (checked as the database owner).
do $$ declare refused boolean := false; begin
  begin
    delete from public.products where id = 'f0f0f0f0-1400-0000-0000-000000000002';
    set constraints all immediate;
  exception when foreign_key_violation then refused := true; end;
  assert refused, 'a product used by an order is not deleted';
end $$;

set role authenticated;
-- Staff cannot delete the business (nothing happens).
set request.jwt.claim.sub = '77777777-7777-7777-7777-777777777777';
delete from public.businesses where id = current_setting('nx.dbid')::uuid;
reset role;
do $$ begin
  assert exists (select 1 from public.businesses where id = current_setting('nx.dbid')::uuid), 'staff cannot delete it';
end $$;

-- The owner deletes it, with everything in it.
set role authenticated;
set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';
delete from public.businesses where id = current_setting('nx.dbid')::uuid;
reset role;
do $$ declare b uuid := current_setting('nx.dbid')::uuid; begin
  assert not exists (select 1 from public.businesses where id = b), 'business gone';
  assert not exists (select 1 from public.orders where business_id = b), 'orders gone';
  assert not exists (select 1 from public.order_items where business_id = b), 'order lines gone';
  assert not exists (select 1 from public.products where business_id = b), 'products gone';
  assert not exists (select 1 from public.data_imports where business_id = b), 'uploads gone';
  assert exists (select 1 from public.businesses where name = 'Sun Skin'), 'other businesses stay';
end $$;

select 'delete business checks passed';
