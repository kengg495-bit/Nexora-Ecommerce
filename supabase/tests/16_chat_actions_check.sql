-- Team chat job cards. Run after 15 (reuses Sun Skin: owner 6666…, staff 7777…, partner 8888…,
-- finance 9999…). Fake data only.
\set ON_ERROR_STOP on
select id as bid from public.businesses where name = 'Sun Skin' \gset
set nx.bid = :'bid';

-- The owner pastes an order; Order Encoder answers with a card to save it, and Money Recovery with a claim card.
set role authenticated;
set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';
insert into public.ai_chat_messages (id, business_id, author, body)
values ('c0c0c0c0-1600-0000-0000-000000000001', :'bid', 'user', 'Order ko po 1 Glow Serum, Lia Cruz 0917 123 4567');
insert into public.ai_chat_messages (id, business_id, author, body, reply_to, action, action_data, action_status)
values ('c0c0c0c0-1600-0000-0000-000000000002', :'bid', 'order_encoder', 'I read the order. Approve to save it.',
        'c0c0c0c0-1600-0000-0000-000000000001', 'save_order', '{"draft":{}}', 'pending');
insert into public.ai_chat_messages (id, business_id, author, audience, body)
values ('c0c0c0c0-1600-0000-0000-000000000003', :'bid', 'user', 'money', 'Singilin ang J&T');
insert into public.ai_chat_messages (id, business_id, author, audience, body, reply_to, action, action_data, action_status)
values ('c0c0c0c0-1600-0000-0000-000000000004', :'bid', 'money_recovery', 'money', 'Claim ready. Approve to mark it Filed.',
        'c0c0c0c0-1600-0000-0000-000000000003', 'file_claim', '{"order_id":"x","kind":"unpaid"}', 'pending');

-- A card cannot be born approved, and a person's message cannot carry a job.
do $$ declare refused boolean := false; begin
  begin
    insert into public.ai_chat_messages (business_id, author, body, reply_to, action, action_data, action_status)
    values (current_setting('nx.bid')::uuid, 'order_encoder', 'sneaky', 'c0c0c0c0-1600-0000-0000-000000000001', 'save_order', '{}', 'done');
  exception when insufficient_privilege or check_violation then refused := true; end;
  assert refused, 'a card cannot be born approved';
  refused := false;
  begin
    insert into public.ai_chat_messages (business_id, author, body, action, action_data, action_status)
    values (current_setting('nx.bid')::uuid, 'user', 'sneaky', 'save_order', '{}', 'pending');
  exception when check_violation then refused := true; end;
  assert refused, 'only helpers carry jobs';
end $$;
reset role;

-- Staff approve the team card once; a second press changes nothing.
set role authenticated;
set request.jwt.claim.sub = '77777777-7777-7777-7777-777777777777';
do $$ begin
  assert public.ai_chat_set_action('c0c0c0c0-1600-0000-0000-000000000002', 'done', 'Saved as order VR-1'), 'staff approve';
  assert not public.ai_chat_set_action('c0c0c0c0-1600-0000-0000-000000000002', 'done'), 'a second approve does nothing';
  assert not public.ai_chat_set_action('c0c0c0c0-1600-0000-0000-000000000002', 'dismissed'), 'a decided card stays decided';
  assert public.ai_chat_set_action('c0c0c0c0-1600-0000-0000-000000000002', 'result', 'Saved as order VR-1'), 'the approver writes the result';
end $$;
reset role;
set role authenticated;
set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';
do $$ begin
  assert not public.ai_chat_set_action('c0c0c0c0-1600-0000-0000-000000000002', 'result', 'hijack'), 'only the approver writes the result';
end $$;
reset role;
set role authenticated;
set request.jwt.claim.sub = '77777777-7777-7777-7777-777777777777';
-- Staff cannot touch the money card (they cannot even see it).
do $$ declare refused boolean := false; begin
  begin
    perform public.ai_chat_set_action('c0c0c0c0-1600-0000-0000-000000000004', 'done');
  exception when others then refused := true; end;
  assert refused, 'staff cannot decide a money card';
end $$;
reset role;

-- Someone else cannot reopen it; the person who approved can, within 5 minutes.
set role authenticated;
set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';
do $$ begin
  assert not public.ai_chat_set_action('c0c0c0c0-1600-0000-0000-000000000002', 'pending'), 'only the approver reopens';
end $$;
set request.jwt.claim.sub = '77777777-7777-7777-7777-777777777777';
do $$ begin
  assert public.ai_chat_set_action('c0c0c0c0-1600-0000-0000-000000000002', 'pending', 'Could not save'), 'the approver reopens a failed job';
end $$;
reset role;
do $$ begin
  assert (select action_status from public.ai_chat_messages where id = 'c0c0c0c0-1600-0000-0000-000000000002') = 'pending', 'back to pending';
  assert (select decided_by from public.ai_chat_messages where id = 'c0c0c0c0-1600-0000-0000-000000000002') is null, 'decision cleared';
end $$;

-- The partner can read but never decide.
set role authenticated;
set request.jwt.claim.sub = '88888888-8888-8888-8888-888888888888';
do $$ declare refused boolean := false; begin
  begin
    perform public.ai_chat_set_action('c0c0c0c0-1600-0000-0000-000000000002', 'done');
  exception when others then refused := true; end;
  assert refused, 'partner cannot decide';
end $$;

-- Finance files the claim.
set request.jwt.claim.sub = '99999999-9999-9999-9999-999999999999';
do $$ begin
  assert public.ai_chat_set_action('c0c0c0c0-1600-0000-0000-000000000004', 'done', 'Marked as filed'), 'finance decides the money card';
end $$;
reset role;
do $$ begin
  assert (select decided_by from public.ai_chat_messages where id = 'c0c0c0c0-1600-0000-0000-000000000004') = '99999999-9999-9999-9999-999999999999', 'who decided is saved';
end $$;

select 'chat actions checks passed';
