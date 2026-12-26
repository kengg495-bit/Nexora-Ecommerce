-- Verity Bot checks: the owner saves the shop's answers, staff read but cannot change them, outsiders see nothing.
-- Run after 07 (reuses Sun Skin: owner 6666…, staff 7777…). Fake data only.
\set ON_ERROR_STOP on
select id as bid from public.businesses where name = 'Sun Skin' \gset
set nx.bid = :'bid';
set role authenticated;

set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';
update public.businesses set bot_info = '{"payment":"COD at GCash po","faqs":[]}' where id = :'bid';
do $$ begin
  begin
    update public.businesses set bot_info = '"text"' where id = current_setting('nx.bid')::uuid;
    assert false, 'the answers must be an object';
  exception when check_violation then null; end;
end $$;

set request.jwt.claim.sub = '77777777-7777-7777-7777-777777777777';
update public.businesses set bot_info = null where id = :'bid';
do $$ begin
  assert (select bot_info ->> 'payment' from public.businesses where id = current_setting('nx.bid')::uuid) = 'COD at GCash po', 'staff read the answers, unchanged';
end $$;

set request.jwt.claim.sub = '12121212-1212-1212-1212-121212121212';
do $$ begin
  assert not exists (select 1 from public.businesses where id = current_setting('nx.bid')::uuid), 'outsiders cannot read the answers';
end $$;

-- Leave the shop as it was for the next checks.
set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';
update public.businesses set bot_info = null where id = :'bid';
reset role;

select 'verity bot checks passed';
