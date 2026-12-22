-- Phase 5.4 checks: Shopee and TikTok Shop orders without a fee get the business's estimated rate;
-- a real fee always wins; other channels pay none; the owner can change the rates.
-- Run after 08 (reuses Sun Skin: owner 6666…). Fake data only.
\set ON_ERROR_STOP on
select id as bid from public.businesses where name = 'Sun Skin' \gset
set nx.bid = :'bid';

insert into public.orders (id, business_id, external_ref, order_date, payment_method, status, channel, collect_amount_centavos, platform_fee_centavos) values
 ('eeeeeeee-1111-0000-0000-000000000001', :'bid', 'FEE-TT', current_date, 'marketplace', 'delivered', 'tiktok', 0, 0),
 ('eeeeeeee-1111-0000-0000-000000000002', :'bid', 'FEE-SH', current_date, 'marketplace', 'delivered', 'shopee', 0, 7000),
 ('eeeeeeee-1111-0000-0000-000000000003', :'bid', 'FEE-SH0', current_date, 'marketplace', 'delivered', 'shopee', 0, 0),
 ('eeeeeeee-1111-0000-0000-000000000004', :'bid', 'FEE-FB', current_date, 'cod', 'delivered', 'facebook', 50000, 0);
insert into public.order_items (business_id, order_id, product_name, quantity, unit_price_centavos) values
 (:'bid', 'eeeeeeee-1111-0000-0000-000000000001', 'Fee Test Gel', 2, 25000),
 (:'bid', 'eeeeeeee-1111-0000-0000-000000000002', 'Fee Test Gel', 2, 25000),
 (:'bid', 'eeeeeeee-1111-0000-0000-000000000003', 'Fee Test Gel', 2, 25000),
 (:'bid', 'eeeeeeee-1111-0000-0000-000000000004', 'Fee Test Gel', 2, 25000);

set role authenticated;
set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';
do $$ declare f record; begin
  -- TikTok Shop, no fee in the file: 8.94% of ₱500 + ₱5 = 44.70 + 5.00
  select platform_fee_centavos, platform_fee_is_estimate, confidence into f from public.order_profit where external_ref = 'FEE-TT';
  assert f.platform_fee_centavos = 4470 + 500 and f.platform_fee_is_estimate and f.confidence = 'estimated', 'tiktok estimate: ' || f::text;
  -- Shopee with a real fee: the real fee wins
  select platform_fee_centavos, platform_fee_is_estimate into f from public.order_profit where external_ref = 'FEE-SH';
  assert f.platform_fee_centavos = 7000 and not f.platform_fee_is_estimate, 'shopee real fee: ' || f::text;
  -- Shopee without a fee: 12.74% of ₱500 + ₱5
  select platform_fee_centavos into f from public.order_profit where external_ref = 'FEE-SH0';
  assert f.platform_fee_centavos = 6370 + 500, 'shopee estimate: ' || f::text;
  -- Facebook: no platform fee
  select platform_fee_centavos, platform_fee_is_estimate into f from public.order_profit where external_ref = 'FEE-FB';
  assert f.platform_fee_centavos = 0 and not f.platform_fee_is_estimate, 'facebook has no platform fee: ' || f::text;

  -- The owner is in TikTok's 0% new-seller period: rates change, profit follows
  update public.businesses set tiktok_fee_bps = 224, tiktok_order_fee_centavos = 0 where id = current_setting('nx.bid')::uuid;
  select platform_fee_centavos into f from public.order_profit where external_ref = 'FEE-TT';
  assert f.platform_fee_centavos = 1120, 'tiktok after owner change: ' || f::text;
end $$;

-- Staff cannot change the rates (the update touches no row).
set request.jwt.claim.sub = '77777777-7777-7777-7777-777777777777';
update public.businesses set shopee_fee_bps = 0 where id = :'bid';
reset role;
do $$ begin
  assert (select shopee_fee_bps from public.businesses where id = current_setting('nx.bid')::uuid) = 1274, 'staff changed the shopee rate';
end $$;

select 'platform fee checks passed';
