-- Auto-reply queue checks. Run after 19 (reuses Sun Skin and its Page from 17: owner 6666…, staff 7777…, partner 8888…).
-- Fake data only.
\set ON_ERROR_STOP on
select id as bid from public.businesses where name = 'Sun Skin' \gset
set nx.bid = :'bid';

-- Off by default: a buyer's message makes no job.
set role service_role;
do $$ declare r jsonb; begin
  assert not (select bot_auto from public.businesses where id = current_setting('nx.bid')::uuid), 'off by default';
  r := public.inbox_record_message('facebook', 'page-sunskin', 'bot-buyer', 'in', 'bot.0', 'hello', '[]', now() - interval '10 minutes');
  assert not (r->>'queued')::boolean and not exists (select 1 from public.bot_jobs), 'no job while the bot is off';
end $$;
reset role;

-- Staff cannot switch it on; the owner can.
set role authenticated;
set request.jwt.claim.sub = '77777777-7777-7777-7777-777777777777';
update public.businesses set bot_auto = true where id = :'bid';
reset role;
do $$ begin assert not (select bot_auto from public.businesses where id = current_setting('nx.bid')::uuid), 'staff cannot switch it on'; end $$;
set role authenticated;
set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';
update public.businesses set bot_auto = true, bot_budget_centavos = 100000 where id = :'bid';
reset role;

set role service_role;
do $$
declare r jsonb; j jsonb; j2 jsonb; t uuid; lock uuid; m1 uuid; ord jsonb := '{"name":"Ana Reyes"}';
begin
  -- Two quick messages, one of them delivered twice: one job.
  r := public.inbox_record_message('facebook', 'page-sunskin', 'bot-buyer', 'in', 'bot.1', 'Hm po?', '[]', now() - interval '1 minute');
  t := (r->>'thread_id')::uuid;
  assert (r->>'queued')::boolean, 'a job is made with the message';
  perform public.inbox_record_message('facebook', 'page-sunskin', 'bot-buyer', 'in', 'bot.2', 'Order po ako', '[]', now() - interval '50 seconds');
  r := public.inbox_record_message('facebook', 'page-sunskin', 'bot-buyer', 'in', 'bot.2', 'Order po ako', '[]', now() - interval '50 seconds');
  assert not (r->>'queued')::boolean, 'the same message again adds nothing';
  assert (select count(*) = 1 and max(version) = 2 from public.bot_jobs where thread_id = t), 'one job per chat';

  -- It waits a few seconds, then only one worker gets it.
  assert public.bot_claim_job(t) is null, 'not yet: more messages may come';
  update public.bot_jobs set run_after = now() - interval '1 second' where thread_id = t;
  j := public.bot_claim_job(t);
  assert (j->>'version')::int = 2, 'taken';
  assert public.bot_claim_job(t) is null and public.bot_claim_job() is null, 'nobody else gets it';
  lock := (j->>'lock_id')::uuid;

  -- The buyer writes while the bot thinks: think again.
  perform public.inbox_record_message('facebook', 'page-sunskin', 'bot-buyer', 'in', 'bot.3', 'COD po', '[]', now() - interval '40 seconds');
  assert public.bot_begin_send(t, lock, 2, 'Hi po!') = 'newer', 'a newer message stops the old answer';
  assert public.bot_finish(t, lock, 2, 0), 'the job stays';
  update public.bot_jobs set run_after = now() - interval '1 second' where thread_id = t;
  j := public.bot_claim_job(t);
  lock := (j->>'lock_id')::uuid;
  assert public.bot_begin_send(t, gen_random_uuid(), 3, 'Hi po!') = 'stop', 'a worker without the lock may not send';
  assert public.bot_begin_send(t, lock, 3, 'Sige po!  Ilan po?') = 'go', 'now it may send';

  -- A retry keeps the "on its way" mark, so a stop halfway can never lead to a second reply.
  assert public.bot_finish(t, lock, 3, 0), 'the job stays';
  assert (select bot_sending is not null from public.inbox_threads where id = t), 'the mark stays';
  update public.bot_jobs set run_after = now() - interval '1 second' where thread_id = t;
  j := public.bot_claim_job(t);
  assert public.bot_finish(t, (j->>'lock_id')::uuid, 3, 0, p_clear => true), 'the job stays';
  assert (select bot_sending is null from public.inbox_threads where id = t), 'cleared only when nothing was sent';
  update public.bot_jobs set run_after = now() - interval '1 second' where thread_id = t;
  j := public.bot_claim_job(t);
  lock := (j->>'lock_id')::uuid;
  assert public.bot_begin_send(t, lock, 3, 'Sige po!  Ilan po?') = 'go', 'sending again';

  -- Meta's echo comes first, with other spaces: still the bot's own, so nothing is paused.
  perform public.inbox_record_message('facebook', 'page-sunskin', 'bot-buyer', 'out', 'bot.out.1', 'Sige po! Ilan po?', '[]', now());
  assert (select by_ai and sent_by is null from public.inbox_messages where external_id = 'bot.out.1'), 'the echo is filed as the bot''s';
  assert (select bot_paused_at is null from public.inbox_threads where id = t), 'the bot does not pause itself';
  r := public.inbox_record_message('facebook', 'page-sunskin', 'bot-buyer', 'out', 'bot.out.1', 'Sige po!  Ilan po?', '[]', now(), null, true);
  assert not (r->>'filed')::boolean, 'filed once';

  -- Done: messages answered, order kept, a person is asked to look.
  select id into m1 from public.inbox_messages where external_id = 'bot.3';
  assert not public.bot_finish(t, lock, 3, null, array[m1], ord, true, 'The bot passed this to your team.'), 'nothing left';
  assert not exists (select 1 from public.bot_jobs where thread_id = t), 'the job is gone';
  assert (select bot_done from public.inbox_messages where id = m1), 'marked answered';
  assert (select bot_sending is null and bot_order = ord and bot_order_done and bot_needs is not null and unread = 1 from public.inbox_threads where id = t), 'the chat shows what waits';

  -- A changed order must be saved again; the same one must not.
  update public.inbox_threads set bot_order_ref = 'SAVED-1' where id = t;
  perform public.bot_finish(t, lock, 3, null, '{}', ord, true, null);
  assert (select bot_order_ref = 'SAVED-1' from public.inbox_threads where id = t), 'the same order stays saved';
  perform public.bot_finish(t, lock, 3, null, '{}', '{"name":"Ana Cruz"}', false, null);
  assert (select bot_order_ref is null and not bot_order_done from public.inbox_threads where id = t), 'a changed order is not saved yet';

  -- A lock that ran out can be taken again, and the first worker can no longer send or finish.
  perform public.inbox_record_message('facebook', 'page-sunskin', 'bot-buyer', 'in', 'bot.4', '2 po', '[]', now());
  update public.bot_jobs set run_after = now() - interval '1 second' where thread_id = t;
  j := public.bot_claim_job();
  update public.bot_jobs set locked_until = now() - interval '1 second' where thread_id = t;
  j2 := public.bot_claim_job();
  assert j2->>'thread_id' = j->>'thread_id' and (j2->>'tries')::int = 2, 'a stuck job is picked up';
  assert public.bot_begin_send(t, (j->>'lock_id')::uuid, 1, 'x') = 'stop' and not public.bot_finish(t, (j->>'lock_id')::uuid, 1), 'the first worker is out';
  assert exists (select 1 from public.bot_jobs where thread_id = t), 'and did not remove the job';

  -- Over 24 hours: no reply.
  update public.inbox_threads set last_inbound_at = now() - interval '25 hours' where id = t;
  assert public.bot_begin_send(t, (j2->>'lock_id')::uuid, 1, 'x') = 'closed', 'Meta''s window is kept';
  update public.inbox_threads set last_inbound_at = now() where id = t;

  -- A person replies from Meta's own inbox: the bot is quiet, now and for the next message.
  perform public.inbox_record_message('facebook', 'page-sunskin', 'bot-buyer', 'out', 'bot.human', 'Ako na po dito', '[]', now());
  assert (select bot_paused_at is not null and bot_needs is null from public.inbox_threads where id = t), 'a person took over';
  assert public.bot_begin_send(t, (j2->>'lock_id')::uuid, 1, 'x') = 'stop', 'a reply already in the making is not sent';
  r := public.inbox_record_message('facebook', 'page-sunskin', 'bot-buyer', 'in', 'bot.5', 'ok po', '[]', now());
  assert not (r->>'queued')::boolean and not exists (select 1 from public.bot_jobs where thread_id = t), 'no job while paused';

  -- An old message that arrives late does not hide the newest one.
  perform public.inbox_record_message('facebook', 'page-sunskin', 'bot-buyer', 'out', 'bot.late', 'lumang sagot', '[]', now() - interval '1 hour');
  assert (select last_preview = 'ok po' and unread >= 1 from public.inbox_threads where id = t), 'a late message changes neither preview nor unread';

  perform public.bot_add_usage(current_setting('nx.bid')::uuid, 1, 1, 25000);
  perform public.bot_add_usage(current_setting('nx.bid')::uuid, 0, 1, 5000);
  assert (select replies = 1 and ai_calls = 2 and cost_micros = 30000 from public.bot_usage where business_id = current_setting('nx.bid')::uuid and month = public.bot_month()), 'usage adds up';
  -- What the worker reads.
  perform 1 from public.products limit 1;
  perform 1 from public.ai_settings limit 1;
end $$;
reset role;

-- Staff resume a chat, but cannot touch the queue, the order or the usage.
set role authenticated;
set request.jwt.claim.sub = '77777777-7777-7777-7777-777777777777';
update public.inbox_threads set bot_paused_at = null, bot_needs = null where external_user_id = 'bot-buyer';
do $$ declare refused int := 0; begin
  assert (select count(*) from public.bot_usage) = 0, 'staff do not see the cost';
  begin perform 1 from public.bot_jobs; exception when insufficient_privilege then refused := refused + 1; end;
  begin update public.inbox_threads set bot_order_ref = 'x'; exception when insufficient_privilege then refused := refused + 1; end;
  begin update public.inbox_threads set bot_sending = 'x'; exception when insufficient_privilege then refused := refused + 1; end;
  begin perform public.bot_claim_job(); exception when insufficient_privilege then refused := refused + 1; end;
  begin perform public.bot_pause(gen_random_uuid()); exception when insufficient_privilege then refused := refused + 1; end;
  begin perform public.bot_add_usage(current_setting('nx.bid')::uuid, 0, 0, -1); exception when insufficient_privilege then refused := refused + 1; end;
  assert refused = 6, 'the queue is for the server only: ' || refused;
end $$;
set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';
do $$ begin
  assert (select bot_paused_at is null from public.inbox_threads where external_user_id = 'bot-buyer'), 'staff resumed it';
  assert (select count(*) from public.bot_usage) = 1, 'the owner sees the cost';
end $$;
update public.businesses set bot_auto = false where id = :'bid';
reset role;

-- With the bot off, a person's reply does not mark chats as paused.
set role service_role;
select public.inbox_record_message('facebook', 'page-sunskin', 'bot-buyer', 'out', 'bot.human.2', 'Salamat po', '[]', now());
reset role;
do $$ begin assert (select bot_paused_at is null from public.inbox_threads where external_user_id = 'bot-buyer'), 'no pause while off'; end $$;

select 'bot auto reply checks passed';
