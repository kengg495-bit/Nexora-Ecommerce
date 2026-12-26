-- Shipping details checks: the shop saves its sender once, staff can read it to book, only the owner or an admin changes it.
-- Run after 07 (reuses Sun Skin: owner 6666…, staff 7777…; product dddd…0001). Fake data only.
\set ON_ERROR_STOP on
select id as bid from public.businesses where name = 'Sun Skin' \gset
set nx.bid = :'bid';
set role authenticated;

set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';
update public.businesses set parcel_weight_grams = 500, parcel_category = 'PARCEL',
  ship_from = '{"name":"Testing Shop","phone":"09180000000","street":"1 Test Rd","city":"Makati City","province":"Metro Manila"}'
  where id = :'bid';
do $$ begin
  begin
    update public.businesses set parcel_weight_grams = 0 where id = current_setting('nx.bid')::uuid;
    assert false, 'a parcel of 0 grams must fail';
  exception when check_violation then null; end;
  begin
    update public.businesses set ship_from = '"text"' where id = current_setting('nx.bid')::uuid;
    assert false, 'the sender must be an object';
  exception when check_violation then null; end;
end $$;

-- Staff read the sender and weigh products, but cannot change the sender (the update touches no row).
set request.jwt.claim.sub = '77777777-7777-7777-7777-777777777777';
update public.businesses set ship_from = null where id = :'bid';
update public.products set weight_grams = 120 where id = 'dddddddd-0000-0000-0000-000000000001';
do $$ begin
  assert (select ship_from ->> 'name' from public.businesses where id = current_setting('nx.bid')::uuid) = 'Testing Shop', 'staff read the sender, unchanged';
  assert (select weight_grams from public.products where id = 'dddddddd-0000-0000-0000-000000000001') = 120, 'staff save a weight';
end $$;

-- Someone who is not a member sees nothing.
set request.jwt.claim.sub = '12121212-1212-1212-1212-121212121212';
do $$ begin
  assert not exists (select 1 from public.businesses where id = current_setting('nx.bid')::uuid), 'outsiders cannot read the sender';
end $$;
reset role;

select 'shipping details checks passed';
