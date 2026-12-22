-- Phase 5.6 checks: remittance report lines are kept and matched; a COD fee above the agreed rate and
-- a fee charged twice become cases; lines with no order are listed; the same file twice adds nothing.
-- Run after 09 (reuses Sun Skin: owner 6666…, staff 7777…; COD fee 2.5% from check 01/03). Fake data only.
\set ON_ERROR_STOP on
select id as bid from public.businesses where name = 'Sun Skin' \gset
set nx.bid = :'bid';
set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';

insert into public.orders (id, business_id, external_ref, order_date, payment_method, status, collect_amount_centavos,
                           courier, tracking_number, delivered_at) values
 ('f0f0f0f0-5600-0000-0000-000000000001', :'bid', 'MT-1', current_date - 10, 'cod', 'delivered', 100000, 'J&T', 'JT-MT-1', now() - interval '8 days'),
 ('f0f0f0f0-5600-0000-0000-000000000002', :'bid', 'MT-2', current_date - 10, 'cod', 'delivered', 100000, 'J&T', 'JT-MT-2', now() - interval '8 days'),
 ('f0f0f0f0-5600-0000-0000-000000000003', :'bid', 'MT-3', current_date - 10, 'cod', 'delivered', 100000, 'J&T', 'JT-MT-3', now() - interval '8 days');
insert into public.data_imports (business_id, kind, file_name) values (:'bid', 'settlement', 'jt-remit.csv') returning id as imp \gset
set nx.imp = :'imp';

set role authenticated;
do $$ declare b uuid := current_setting('nx.bid')::uuid; r jsonb; rows jsonb := '[
    {"row":1,"ref":"JT-MT-1","status":"delivered","collection_fee":6000,"settled_amount":94000,"settled_on":"2026-12-20"},
    {"row":2,"ref":"JT-MT-2","status":"delivered","collection_fee":2500,"settled_amount":97500,"settled_on":"2026-12-20"},
    {"row":3,"ref":"JT-MT-2","status":"delivered","collection_fee":2500,"settled_amount":0,"settled_on":"2026-12-20"},
    {"row":4,"ref":"JT-MT-3","status":"delivered","collection_fee":2500,"settled_amount":97500,"settled_on":"2026-12-20"},
    {"row":5,"ref":"JT-NOPE-9","status":"delivered","collection_fee":2500,"settled_amount":50000,"settled_on":"2026-12-20"}]';
begin
  r := public.apply_settlement_report(b, current_setting('nx.imp')::uuid, 'J&T remittance', rows);
  assert (r ->> 'matched')::int = 4 and jsonb_array_length(r -> 'errors') = 1, 'report applied: ' || r::text;
  assert (select count(*) from public.settlement_lines where business_id = b and ref like 'JT-%') = 5, 'every line kept, matched or not';

  -- ₱60 fee where 2.5% of ₱1,000 = ₱25 was agreed: ₱35 over
  assert (select amount_centavos from public.recovery_cases(b) where external_ref = 'MT-1' and kind = 'fee_overcharged') = 3500, 'fee overcharged';
  -- MT-2 charged ₱25 twice: ₱25 extra
  assert (select amount_centavos from public.recovery_cases(b) where external_ref = 'MT-2' and kind = 'double_fee') = 2500, 'double fee';
  -- MT-3 is right: no case
  assert not exists (select 1 from public.recovery_cases(b) where external_ref = 'MT-3'), 'a correct line is not a case';
  -- The line with no order is listed
  assert (select count(*) from public.recovery_unmatched_lines(b) where ref = 'JT-NOPE-9') = 1, 'unmatched line listed';

  -- The same file again adds no lines and no new double fee
  r := public.apply_settlement_report(b, current_setting('nx.imp')::uuid, 'J&T remittance', rows);
  assert (select count(*) from public.settlement_lines where business_id = b and ref like 'JT-%') = 5, 'same file twice adds nothing';
  assert (select amount_centavos from public.recovery_cases(b) where external_ref = 'MT-1' and kind = 'fee_overcharged') = 3500, 'still one overcharge';
  assert (select count(*) from public.recovery_cases(b) where kind = 'double_fee') = 1, 'still one double fee';

  -- The owner files the new kind of claim
  perform public.set_recovery_claim(b, 'f0f0f0f0-5600-0000-0000-000000000001', 'fee_overcharged', 'filed');
  assert (select amount_centavos from public.recovery_claims where order_id = 'f0f0f0f0-5600-0000-0000-000000000001') = 3500, 'claim filed with the amount';

  -- Once the order is uploaded, the line is no longer unmatched
  insert into public.orders (business_id, external_ref, order_date, payment_method, status, collect_amount_centavos, tracking_number)
  values (b, 'MT-9', current_date - 5, 'cod', 'shipped', 50000, 'JT-NOPE-9');
  assert (select count(*) from public.recovery_unmatched_lines(b) where ref = 'JT-NOPE-9') = 0, 'matched after the order arrives';
end $$;

-- Staff upload reports but read no lines and no unmatched list.
set request.jwt.claim.sub = '77777777-7777-7777-7777-777777777777';
do $$ declare b uuid := current_setting('nx.bid')::uuid; r jsonb; begin
  r := public.apply_settlement_report(b, current_setting('nx.imp')::uuid, 'J&T remittance', '[{"row":1,"ref":"JT-STAFF-1","collection_fee":100,"settled_amount":100,"settled_on":"2026-12-21"}]');
  assert jsonb_array_length(r -> 'errors') = 1, 'staff line has no order: ' || r::text;
  assert (select count(*) from public.settlement_lines) = 0, 'staff read no lines';
  assert (select count(*) from public.recovery_unmatched_lines(b)) = 0, 'staff get no unmatched list';
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.settlement_lines where ref = 'JT-STAFF-1') = 1, 'the staff upload was kept';
end $$;

select 'recovery matching checks passed';
