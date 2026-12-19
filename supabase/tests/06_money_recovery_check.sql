-- Phase 5 checks: Money recovery finds what couriers and platforms owe, and only money roles act on it.
-- Run after 05 (reuses Sun Skin: owner 6666…, staff 7777…, partner 8888…, finance 9999…). Fake data only.
\set ON_ERROR_STOP on
select id as bid from public.businesses where name = 'Sun Skin' \gset
set nx.bid = :'bid';
-- As the owner (item costs may only be set by money roles), still with the database owner's rights.
set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';

-- Orders written as the database owner, like an upload would.
insert into public.orders (id, business_id, external_ref, order_date, payment_method, status, collect_amount_centavos,
                           collection_fee_centavos, courier, tracking_number, delivered_at) values
 ('cccccccc-0000-0000-0000-000000000001', :'bid', 'REC-1', current_date - 22, 'cod', 'delivered', 100000, 2000, 'J&T', 'JT-REC-1', now() - interval '20 days');
insert into public.orders (id, business_id, external_ref, order_date, payment_method, status, collect_amount_centavos,
                           collection_fee_centavos, settlement_status, settled_amount_centavos, settled_on) values
 ('cccccccc-0000-0000-0000-000000000002', :'bid', 'REC-2', current_date - 15, 'cod', 'delivered', 100000, 2000, 'settled', 90000, current_date - 3),
 ('cccccccc-0000-0000-0000-000000000005', :'bid', 'REC-5', current_date - 15, 'cod', 'delivered', 100000, 2000, 'settled', 98000, current_date - 3);
-- A marketplace payout is the order minus the commission: not underpaid.
insert into public.orders (id, business_id, external_ref, order_date, channel, payment_method, status, collect_amount_centavos,
                           platform_fee_centavos, settlement_status, settled_amount_centavos, settled_on) values
 ('cccccccc-0000-0000-0000-000000000007', :'bid', 'REC-7', current_date - 15, 'shopee', 'marketplace', 'delivered', 100000, 15000, 'settled', 85000, current_date - 3);
insert into public.orders (id, business_id, external_ref, order_date, payment_method, status, collect_amount_centavos, return_condition) values
 ('cccccccc-0000-0000-0000-000000000003', :'bid', 'REC-3', current_date - 20, 'cod', 'refused', 59900, 'lost'),
 ('cccccccc-0000-0000-0000-000000000004', :'bid', 'REC-4', current_date - 30, 'cod', 'refused', 59900, null),
 ('cccccccc-0000-0000-0000-000000000006', :'bid', 'REC-6', current_date - 3, 'cod', 'refused', 59900, null);
insert into public.order_items (business_id, order_id, product_name, quantity, unit_price_centavos, unit_cost_centavos)
select :'bid', id, 'Serum 30ml', 1, 59900, 30000 from public.orders where id::text like 'cccccccc%';

set role authenticated;
set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';
do $$ declare b uuid := current_setting('nx.bid')::uuid; begin
  assert (select amount_centavos from public.recovery_cases(b) where external_ref = 'REC-1' and kind = 'unpaid') = 98000, 'unpaid: collect minus fee';
  assert (select amount_centavos from public.recovery_cases(b) where external_ref = 'REC-2' and kind = 'underpaid') = 8000, 'underpaid: the shortfall';
  assert (select amount_centavos from public.recovery_cases(b) where external_ref = 'REC-3' and kind = 'lost_return') = 30000, 'lost return: the item cost';
  assert (select amount_centavos from public.recovery_cases(b) where external_ref = 'REC-4' and kind = 'return_late') = 30000, 'late return after 14 days';
  assert not exists (select 1 from public.recovery_cases(b) where external_ref in ('REC-5', 'REC-6', 'REC-7')), 'paid in full, a fresh return and a marketplace payout after commission are not cases';
  assert (select claim_status from public.recovery_cases(b) where external_ref = 'REC-1') is null, 'not filed yet';
  perform public.set_recovery_claim(b, 'cccccccc-0000-0000-0000-000000000001', 'unpaid', 'filed', null, 'Ticket 123 with J&T');
  assert (select claim_status from public.recovery_cases(b) where external_ref = 'REC-1') = 'filed', 'owner filed it';
  assert (select claim_note from public.recovery_cases(b) where external_ref = 'REC-1') = 'Ticket 123 with J&T', 'note kept';
  assert (select amount_centavos from public.recovery_claims where order_id = 'cccccccc-0000-0000-0000-000000000001') = 98000, 'filing keeps the case amount';
end $$;

-- Staff see no money and cannot act.
set request.jwt.claim.sub = '77777777-7777-7777-7777-777777777777';
do $$ declare b uuid := current_setting('nx.bid')::uuid; begin
  assert (select count(*) from public.recovery_cases(b)) = 0, 'staff see no cases';
  assert (select count(*) from public.recovery_claims) = 0, 'staff read no claims';
  begin
    perform public.set_recovery_claim(b, 'cccccccc-0000-0000-0000-000000000002', 'underpaid', 'filed');
    raise exception 'staff filed';
  exception when raise_exception then if sqlerrm = 'staff filed' then raise; end if;
  end;
end $$;

-- A partner reads the cases but cannot act.
set request.jwt.claim.sub = '88888888-8888-8888-8888-888888888888';
do $$ declare b uuid := current_setting('nx.bid')::uuid; begin
  assert (select count(*) from public.recovery_cases(b) where external_ref like 'REC-%') = 4, 'partner reads the cases';
  begin
    perform public.set_recovery_claim(b, 'cccccccc-0000-0000-0000-000000000002', 'underpaid', 'filed');
    raise exception 'partner filed';
  exception when raise_exception then if sqlerrm = 'partner filed' then raise; end if;
  end;
end $$;

-- Finance records the win; then puts another back to "to do".
set request.jwt.claim.sub = '99999999-9999-9999-9999-999999999999';
do $$ declare b uuid := current_setting('nx.bid')::uuid; begin
  perform public.set_recovery_claim(b, 'cccccccc-0000-0000-0000-000000000001', 'unpaid', 'won', 98000);
  assert (select status from public.recovery_claims where order_id = 'cccccccc-0000-0000-0000-000000000001') = 'won', 'finance marked it won';
  assert (select resolved_at from public.recovery_claims where order_id = 'cccccccc-0000-0000-0000-000000000001') is not null, 'resolved time set';
  assert (select note from public.recovery_claims where order_id = 'cccccccc-0000-0000-0000-000000000001') = 'Ticket 123 with J&T', 'note survives';
  perform public.set_recovery_claim(b, 'cccccccc-0000-0000-0000-000000000003', 'lost_return', 'dismissed');
  perform public.set_recovery_claim(b, 'cccccccc-0000-0000-0000-000000000003', 'lost_return', null);
  assert not exists (select 1 from public.recovery_claims where order_id = 'cccccccc-0000-0000-0000-000000000003'), 'back to to do';
end $$;

reset role;
select 'money recovery checks passed';
