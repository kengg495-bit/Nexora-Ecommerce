-- Encode-an-order checks. Run after 03 (reuses the Sun Skin business and its members).
\set ON_ERROR_STOP on
set role authenticated;

-- Staff encode a COD order: one known product (by id) and one new product (by name).
set request.jwt.claim.sub = '77777777-7777-7777-7777-777777777777';
select id as bid from public.businesses where name = 'Sun Skin' \gset
set nx.bid = :'bid';
do $$ declare
  b uuid := current_setting('nx.bid')::uuid;
  serum uuid;
  o uuid;
  r record;
begin
  select id into serum from public.products where business_id = b and sku = 'SER-01';
  o := public.encode_order(b,
    '{"ref":"ENC-1","date":"2026-12-18","channel":"facebook","payment":"cod","customer_name":"Lia Cruz",
      "customer_phone":"09171234567","address":"12 Mabini St","city":"Quezon City","province":"Metro Manila",
      "shipping_fee_charged":5000,"discount":1000,"notes":"Call before delivery"}',
    jsonb_build_array(
      jsonb_build_object('product_id', serum, 'product', 'Glow Serum', 'qty', 2, 'unit_price', 59900),
      '{"product":"Lip Tint","qty":1,"unit_price":25000}'::jsonb));
  select * into r from public.orders where id = o;
  -- 2 x 599 + 250 - 10 + 50 = 1488.00
  assert r.collect_amount_centavos = 148800, 'COD collect amount ' || r.collect_amount_centavos;
  assert r.address = '12 Mabini St' and r.notes = 'Call before delivery' and r.status = 'confirmed', 'fields saved';
  assert r.collected_by = 'courier' and r.settlement_status = 'pending', 'COD defaults';
  assert (select count(*) from public.order_items where order_id = o) = 2, 'two items';
  assert exists (select 1 from public.products where business_id = b and name = 'Lip Tint'), 'new product created';

  -- The same order number is refused, not overwritten.
  begin
    perform public.encode_order(b, '{"ref":"ENC-1","payment":"cod"}', '[{"product":"Lip Tint","qty":1,"unit_price":25000}]');
    raise exception 'duplicate accepted';
  exception when unique_violation then null;
  end;

  -- Prepaid: nothing to collect.
  o := public.encode_order(b, '{"ref":"ENC-2","payment":"prepaid"}', '[{"product":"Lip Tint","qty":2,"unit_price":25000}]');
  assert (select collect_amount_centavos from public.orders where id = o) = 0, 'prepaid collects nothing';
end $$;

-- Staff still cannot read the cost that was filled in for the serum line.
do $$ begin
  begin
    perform unit_cost_centavos from public.order_items limit 1;
    raise exception 'staff read cost';
  exception when insufficient_privilege then null;
  end;
end $$;

-- The owner sees the cost frozen from the product (150.00 per serum).
set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';
do $$ begin
  assert (select cogs_centavos from public.order_profit p join public.orders o on o.id = p.order_id
          where o.external_ref = 'ENC-1') = 30000, 'serum cost frozen; lip tint has no cost yet';
end $$;

-- A partner (read-only) and a stranger cannot encode.
set request.jwt.claim.sub = '88888888-8888-8888-8888-888888888888';
do $$ begin
  begin
    perform public.encode_order(current_setting('nx.bid')::uuid, '{"ref":"ENC-3"}', '[{"product":"x","qty":1,"unit_price":1}]');
    raise exception 'partner encoded';
  exception when raise_exception then
    if sqlerrm = 'partner encoded' then raise; end if;
  end;
end $$;

reset role;
select 'encode order checks passed';
