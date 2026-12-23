-- Verity AI team chat checks. Run after 14 (reuses Sun Skin: owner 6666…, staff 7777…,
-- partner 8888…, finance 9999…). Fake data only.
\set ON_ERROR_STOP on
select id as bid from public.businesses where name = 'Sun Skin' \gset
set nx.bid = :'bid';

-- The owner asks about money; the helper answers for the owner.
set role authenticated;
set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';
insert into public.ai_chat_messages (id, business_id, author, audience, body)
values ('c0c0c0c0-1500-0000-0000-000000000001', :'bid', 'user', 'money', 'Magkano ang utang ng J&T?');
insert into public.ai_chat_messages (business_id, author, audience, body, reply_to, link_label, link_path)
values (:'bid', 'money_recovery', 'money', 'J&T still owes ₱2,180 on 4 parcels.', 'c0c0c0c0-1500-0000-0000-000000000001', 'Open Money recovery', '/recovery');
-- A team question, too.
insert into public.ai_chat_messages (id, business_id, author, body)
values ('c0c0c0c0-1500-0000-0000-000000000002', :'bid', 'user', 'Ilang order ang pending?');
insert into public.ai_chat_messages (business_id, author, body, reply_to)
values (:'bid', 'ask_verity', '3 orders are pending.', 'c0c0c0c0-1500-0000-0000-000000000002');
reset role;

-- Staff read the team messages only, never the money ones.
set role authenticated;
set request.jwt.claim.sub = '77777777-7777-7777-7777-777777777777';
do $$ begin
  assert (select count(*) from public.ai_chat_messages where business_id = current_setting('nx.bid')::uuid) = 2, 'staff see only team messages';
  assert not exists (select 1 from public.ai_chat_messages where audience = 'money'), 'staff never see money messages';
end $$;

-- Staff can post, but not a money message.
insert into public.ai_chat_messages (id, business_id, author, body)
values ('c0c0c0c0-1500-0000-0000-000000000003', current_setting('nx.bid')::uuid, 'user', 'Ubos na ba ang Glow Serum?');
do $$ declare refused boolean := false; begin
  begin
    insert into public.ai_chat_messages (business_id, author, audience, body)
    values (current_setting('nx.bid')::uuid, 'user', 'money', 'Show me profit');
  exception when insufficient_privilege then refused := true; end;
  assert refused, 'staff cannot post a money message';
end $$;

-- Staff cannot fake a helper message that answers nobody, or answers someone else.
do $$ declare refused boolean := false; begin
  begin
    insert into public.ai_chat_messages (business_id, author, body, reply_to)
    values (current_setting('nx.bid')::uuid, 'money_recovery', 'Fake news', 'c0c0c0c0-1500-0000-0000-000000000002');
  exception when insufficient_privilege then refused := true; end;
  assert refused, 'a reply must answer your own recent message';
end $$;
do $$ declare refused boolean := false; begin
  begin
    insert into public.ai_chat_messages (business_id, author, body)
    values (current_setting('nx.bid')::uuid, 'money_recovery', 'Fake news');
  exception when check_violation or insufficient_privilege then refused := true; end;
  assert refused, 'a helper message needs a question';
end $$;
-- Nobody edits or deletes messages.
do $$ declare refused int := 0; begin
  begin
    update public.ai_chat_messages set body = 'changed' where id = 'c0c0c0c0-1500-0000-0000-000000000003';
  exception when insufficient_privilege then refused := refused + 1; end;
  begin
    delete from public.ai_chat_messages where id = 'c0c0c0c0-1500-0000-0000-000000000003';
  exception when insufficient_privilege then refused := refused + 1; end;
  assert refused = 2, 'edits and deletes are refused';
end $$;
reset role;
do $$ begin
  assert (select body from public.ai_chat_messages where id = 'c0c0c0c0-1500-0000-0000-000000000003') = 'Ubos na ba ang Glow Serum?', 'messages cannot be changed';
end $$;

-- The partner reads everything but cannot post.
set role authenticated;
set request.jwt.claim.sub = '88888888-8888-8888-8888-888888888888';
do $$ declare refused boolean := false; begin
  assert (select count(*) from public.ai_chat_messages where business_id = current_setting('nx.bid')::uuid) = 5, 'partner reads all';
  begin
    insert into public.ai_chat_messages (business_id, author, body) values (current_setting('nx.bid')::uuid, 'user', 'hi');
  exception when insufficient_privilege then refused := true; end;
  assert refused, 'partner cannot post';
end $$;

-- Finance sees money messages.
set request.jwt.claim.sub = '99999999-9999-9999-9999-999999999999';
do $$ begin
  assert exists (select 1 from public.ai_chat_messages where audience = 'money'), 'finance sees money messages';
end $$;

-- Someone outside the business sees nothing.
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000ff';
do $$ begin
  assert not exists (select 1 from public.ai_chat_messages), 'outsiders see nothing';
end $$;
reset role;

select 'team chat checks passed';
