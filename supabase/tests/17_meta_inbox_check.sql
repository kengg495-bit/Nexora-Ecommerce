-- Meta inbox checks. Run after 16 (reuses Sun Skin: owner 6666…, staff 7777…, partner 8888…, finance 9999…).
-- Fake data only.
\set ON_ERROR_STOP on
select id as bid from public.businesses where name = 'Sun Skin' \gset
set nx.bid = :'bid';

-- The server connects a Page and keeps its token.
insert into public.channel_connections (id, business_id, platform, external_id, page_id, name)
values ('c0c0c0c0-1700-0000-0000-000000000001', :'bid', 'facebook', 'page-sunskin', 'page-sunskin', 'Sun Skin PH');
insert into public.channel_tokens (connection_id, token_cipher) values ('c0c0c0c0-1700-0000-0000-000000000001', 'v1.fake.cipher');

-- The webhook files messages with the secret key.
set role service_role;
do $$ declare r jsonb; r2 jsonb; begin
  r := public.inbox_record_message('facebook', 'page-sunskin', 'buyer-1', 'in', 'mid.1', 'Hm po Glow Serum?', '[]', now() - interval '2 hours');
  assert (r->>'filed')::boolean and (r->>'new_thread')::boolean, 'first message makes a thread';
  r2 := public.inbox_record_message('facebook', 'page-sunskin', 'buyer-1', 'in', 'mid.1', 'Hm po Glow Serum?', '[]', now() - interval '2 hours');
  assert not (r2->>'filed')::boolean, 'the same message is filed once';
  assert r2->>'thread_id' = r->>'thread_id', 'same buyer, same thread';
  r2 := public.inbox_record_message('facebook', 'page-sunskin', 'buyer-1', 'in', 'mid.2', '', '[{"type":"image","url":"https://example.invalid/a.jpg"}]', now() - interval '1 hour');
  assert (r2->>'filed')::boolean, 'a photo is filed';
  r2 := public.inbox_record_message('facebook', 'page-unknown', 'buyer-9', 'in', 'mid.9', 'hello', '[]', now());
  assert not (r2->>'filed')::boolean, 'a Page nobody connected is ignored';
end $$;
reset role;
do $$ begin
  assert (select unread from public.inbox_threads where external_user_id = 'buyer-1') = 2, 'two unread';
  assert (select last_preview from public.inbox_threads where external_user_id = 'buyer-1') = '[photo or file]', 'preview of a photo';
  assert (select last_inbound_at from public.inbox_threads where external_user_id = 'buyer-1') > now() - interval '61 minutes', 'reply window from the last buyer message';
end $$;

-- A reply from the Page clears unread.
set role service_role;
select public.inbox_record_message('facebook', 'page-sunskin', 'buyer-1', 'out', 'mid.3', 'Available po, ₱599.', '[]', now(), '66666666-6666-6666-6666-666666666666', true);
reset role;
do $$ begin
  assert (select unread from public.inbox_threads where external_user_id = 'buyer-1') = 0, 'reply clears unread';
  assert (select count(*) from public.inbox_messages where business_id = current_setting('nx.bid')::uuid) = 3, 'three messages';
end $$;

-- Staff read the inbox and the connection, never the token.
set role authenticated;
set request.jwt.claim.sub = '77777777-7777-7777-7777-777777777777';
do $$ declare refused boolean := false; begin
  assert (select count(*) from public.inbox_threads) = 1, 'staff see the thread';
  assert (select count(*) from public.inbox_messages) = 3, 'staff see the messages';
  assert (select count(*) from public.channel_connections) = 1, 'staff see the connection';
  begin perform 1 from public.channel_tokens; exception when insufficient_privilege then refused := true; end;
  assert refused, 'no member reads a token';
end $$;

-- Staff can mark a thread done, but cannot write messages, rename buyers or file messages.
update public.inbox_threads set status = 'done' where external_user_id = 'buyer-1';
do $$ declare refused int := 0; begin
  begin
    insert into public.inbox_messages (business_id, thread_id, direction, body)
    select business_id, id, 'out', 'fake' from public.inbox_threads limit 1;
  exception when insufficient_privilege then refused := refused + 1; end;
  begin
    update public.inbox_threads set customer_name = 'Someone else';
  exception when insufficient_privilege then refused := refused + 1; end;
  begin
    perform public.inbox_record_message('facebook', 'page-sunskin', 'buyer-2', 'in', 'mid.x', 'fake', '[]', now());
  exception when insufficient_privilege then refused := refused + 1; end;
  assert refused = 3, 'staff cannot write messages, rename buyers or file messages';
end $$;
reset role;
do $$ begin
  assert (select status from public.inbox_threads where external_user_id = 'buyer-1') = 'done', 'staff marked it done';
end $$;

-- Partners and viewers never see buyer chats.
set role authenticated;
set request.jwt.claim.sub = '88888888-8888-8888-8888-888888888888';
do $$ begin
  assert (select count(*) from public.inbox_threads) = 0, 'partner sees no threads';
  assert (select count(*) from public.inbox_messages) = 0, 'partner sees no messages';
  assert (select count(*) from public.channel_connections) = 0, 'partner sees no connections';
end $$;
reset role;

-- A new buyer message reopens a done thread.
set role service_role;
select public.inbox_record_message('facebook', 'page-sunskin', 'buyer-1', 'in', 'mid.4', 'Sige po order na', '[]', now());
reset role;
do $$ begin
  assert (select status from public.inbox_threads where external_user_id = 'buyer-1') = 'open', 'a new message reopens the thread';
end $$;

-- A second business cannot take a Page that is already connected.
do $$ declare refused boolean := false; begin
  begin
    insert into public.channel_connections (business_id, platform, external_id, page_id, name)
    select id, 'facebook', 'page-sunskin', 'page-sunskin', 'Copy' from public.businesses where id <> current_setting('nx.bid')::uuid limit 1;
  exception when unique_violation then refused := true; end;
  assert refused or not exists (select 1 from public.businesses where id <> current_setting('nx.bid')::uuid), 'one Page, one business';
end $$;

select 'meta inbox checks passed';
