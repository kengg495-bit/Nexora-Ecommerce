-- Phase 6.2 checks: "Remove sample data" removes only what the sample shop added.
-- Run after 12 (reuses Sun Skin: owner 6666…, staff 7777…; order MT-3 from check 10). Fake data only.
\set ON_ERROR_STOP on
select id as bid from public.businesses where name = 'Sun Skin' \gset
set nx.bid = :'bid';
set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';

-- A sample upload with one order, a sample product only it uses, and a sample-SKU product a real order also uses
insert into public.data_imports (business_id, kind, file_name, is_sample) values (:'bid', 'orders', 'sample-orders.csv', true)
returning id as simp \gset
insert into public.products (id, business_id, sku, name, selling_price_centavos) values
 ('f0f0f0f0-6200-0000-0000-000000000001', :'bid', 'SMP-1', 'Sample Serum', 59900),
 ('f0f0f0f0-6200-0000-0000-000000000002', :'bid', 'SMP-2', 'Sample Soap', 24900);
insert into public.orders (id, business_id, external_ref, order_date, payment_method, status, collect_amount_centavos, import_id)
values ('f0f0f0f0-6200-0000-0000-000000000003', :'bid', 'SMP-ORDER-1', current_date - 3, 'cod', 'delivered', 59900, :'simp');
insert into public.order_items (business_id, order_id, product_id, product_name, quantity, unit_price_centavos, unit_cost_centavos) values
 (:'bid', 'f0f0f0f0-6200-0000-0000-000000000003', 'f0f0f0f0-6200-0000-0000-000000000001', 'Sample Serum', 1, 59900, 18000),
 (:'bid', 'f0f0f0f0-5600-0000-0000-000000000003', 'f0f0f0f0-6200-0000-0000-000000000002', 'Sample Soap', 1, 24900, 7500);

-- Staff cannot remove it
set role authenticated;
set request.jwt.claim.sub = '77777777-7777-7777-7777-777777777777';
do $$ declare refused boolean := false; begin
  begin perform public.remove_sample_shop(current_setting('nx.bid')::uuid, '{SMP-1,SMP-2}');
  exception when insufficient_privilege then refused := true; end;
  assert refused, 'staff cannot remove the sample shop';
end $$;
reset role;

-- The owner removes it
set role authenticated;
set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';
do $$ declare b uuid := current_setting('nx.bid')::uuid; r jsonb; begin
  r := public.remove_sample_shop(b, '{SMP-1,SMP-2}');
  assert (r ->> 'orders')::int = 1 and (r ->> 'products')::int = 1, 'removed one order and one product: ' || r::text;
end $$;
reset role;

do $$ declare b uuid := current_setting('nx.bid')::uuid; begin
  assert not exists (select 1 from public.orders where id = 'f0f0f0f0-6200-0000-0000-000000000003'), 'sample order gone';
  assert not exists (select 1 from public.products where id = 'f0f0f0f0-6200-0000-0000-000000000001'), 'sample-only product gone';
  assert exists (select 1 from public.products where id = 'f0f0f0f0-6200-0000-0000-000000000002'), 'product a real order uses stays';
  assert exists (select 1 from public.orders where id = 'f0f0f0f0-5600-0000-0000-000000000003'), 'real order stays';
  assert not exists (select 1 from public.data_imports where business_id = b and is_sample), 'sample upload records gone';
  assert exists (select 1 from public.data_imports where business_id = b and not is_sample), 'real uploads stay';
end $$;

select 'sample shop checks passed';
