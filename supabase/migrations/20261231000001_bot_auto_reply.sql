-- =====================================================================
-- Verity Bot answers real buyers: the queue behind it.
--   businesses.bot_auto / bot_budget_centavos   on/off (off by default) and the monthly AI budget
--   inbox_threads.bot_*    paused by a person, needs a person, the order so far, the reply being sent
--   inbox_messages.bot_done   buyer messages the bot already answered
--   bot_jobs               one waiting job per chat (server only)
--   bot_usage              AI calls and cost per shop and month
-- A job is added in the same step that saves the buyer's message, so neither can exist without the other.
-- Adds columns, tables and functions, and replaces inbox_record_message. Deletes no data.
-- =====================================================================

alter table public.businesses
  add column if not exists bot_auto boolean not null default false,
  add column if not exists bot_budget_centavos int not null default 50000 check (bot_budget_centavos between 0 and 10000000);

alter table public.inbox_threads
  add column if not exists bot_paused_at timestamptz,
  add column if not exists bot_needs text check (char_length(bot_needs) <= 300),       -- why a person should look; null: nothing waits
  add column if not exists bot_order jsonb check (pg_column_size(bot_order) <= 20000),  -- the order so far, checked by the app
  add column if not exists bot_order_done boolean not null default false,               -- the buyer said yes to it
  add column if not exists bot_order_ref text check (char_length(bot_order_ref) <= 100), -- set once a person saved it to Orders
  add column if not exists bot_sending text check (char_length(bot_sending) <= 4000);   -- the reply on its way to Meta

alter table public.inbox_messages add column if not exists bot_done boolean not null default false;

create table if not exists public.bot_jobs (
  thread_id     uuid primary key references public.inbox_threads (id) on delete cascade,   -- one job per chat
  business_id   uuid not null references public.businesses (id) on delete cascade,
  version       int not null default 1,      -- goes up with every new buyer message
  tries         int not null default 0,
  run_after     timestamptz not null,
  lock_id       uuid,
  locked_until  timestamptz,
  created_at    timestamptz not null default now()
);
create index if not exists bot_jobs_due on public.bot_jobs (run_after);
create index if not exists bot_jobs_business on public.bot_jobs (business_id);

create table if not exists public.bot_usage (
  business_id   uuid not null references public.businesses (id) on delete cascade,
  month         date not null,               -- first day of the month, Manila time
  replies       int not null default 0,
  ai_calls      int not null default 0,
  cost_micros   bigint not null default 0,   -- millionths of a peso, at paid AI prices
  primary key (business_id, month)
);

alter table public.bot_jobs enable row level security;
alter table public.bot_usage enable row level security;
drop policy if exists bot_usage_select on public.bot_usage;
create policy bot_usage_select on public.bot_usage for select to authenticated using (public.has_role(business_id, '{owner,admin}'));
revoke all on public.bot_jobs, public.bot_usage from anon, authenticated;
grant select on public.bot_usage to authenticated;
grant select, insert, update, delete on public.bot_jobs, public.bot_usage to service_role;
-- A person pauses, resumes or finishes a chat. The order and the sending mark stay with the server.
grant update (bot_paused_at, bot_needs) on public.inbox_threads to authenticated;

create or replace function public.bot_month() returns date language sql stable set search_path = '' as $$
  select date_trunc('month', now() at time zone 'Asia/Manila')::date;
$$;
revoke execute on function public.bot_month() from public, anon, authenticated;
grant execute on function public.bot_month() to service_role;

-- ---------- Filing one message (server only) ----------
-- As before, and new: a message that arrives late no longer hides a newer one; a buyer's message queues the
-- bot; a reply from a person (in Verity or in Meta's own inbox) makes the bot quiet in that chat.
create or replace function public.inbox_record_message(
  p_platform text, p_account_id text, p_customer_id text, p_direction text, p_external_id text,
  p_body text, p_attachments jsonb default '[]', p_at timestamptz default now(), p_sent_by uuid default null,
  p_by_ai boolean default false
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c public.channel_connections;
  t public.inbox_threads;
  is_new_thread boolean := false;
  inserted int;
  newest boolean;
  auto boolean;
  from_bot boolean := false;
  queued boolean := false;
  preview text := left(coalesce(nullif(btrim(p_body), ''), case when jsonb_array_length(coalesce(p_attachments, '[]')) > 0 then '[photo or file]' else '' end), 200);
begin
  if p_direction not in ('in', 'out') then raise exception 'bad direction'; end if;
  select * into c from public.channel_connections where platform = p_platform and external_id = p_account_id and status <> 'disconnected';
  if not found then return jsonb_build_object('filed', false, 'reason', 'no connection'); end if;

  select * into t from public.inbox_threads where connection_id = c.id and external_user_id = p_customer_id for update;
  if not found then
    insert into public.inbox_threads (business_id, connection_id, external_user_id, last_message_at)
    values (c.business_id, c.id, p_customer_id, p_at)
    on conflict (connection_id, external_user_id) do nothing;
    select * into t from public.inbox_threads where connection_id = c.id and external_user_id = p_customer_id for update;
    is_new_thread := true;
  end if;

  -- Meta sends the bot's own reply back as an "echo", sometimes before the server has filed it. It is the
  -- bot's when it has the words the bot is sending right now (spaces may differ).
  if p_direction = 'out' and p_sent_by is null then
    from_bot := p_by_ai or (t.bot_sending is not null
      and regexp_replace(t.bot_sending, '\s+', '', 'g') = regexp_replace(coalesce(p_body, ''), '\s+', '', 'g'));
  end if;

  insert into public.inbox_messages (business_id, thread_id, direction, external_id, body, attachments, sent_by, by_ai, created_at)
  values (c.business_id, t.id, p_direction, nullif(p_external_id, ''), left(coalesce(p_body, ''), 4000),
          coalesce(p_attachments, '[]'), p_sent_by, p_by_ai or from_bot, p_at)
  on conflict (external_id) do nothing;
  get diagnostics inserted = row_count;

  if inserted > 0 then
    newest := is_new_thread or p_at >= t.last_message_at;
    update public.inbox_threads set
      last_message_at = greatest(last_message_at, p_at),
      last_preview = case when newest then preview else last_preview end,
      last_inbound_at = case when p_direction = 'in' then greatest(coalesce(last_inbound_at, p_at), p_at) else last_inbound_at end,
      unread = case when p_direction = 'in' then least(unread + 1, 100000) when newest then 0 else unread end,
      status = case when p_direction = 'in' then 'open' else status end
    where id = t.id;
    update public.channel_connections set last_event_at = now(), status = 'active', last_error = null where id = c.id and p_direction = 'in';

    select bot_auto into auto from public.businesses where id = c.business_id;
    if auto and p_direction = 'in' and t.bot_paused_at is null then
      -- A few seconds' wait, so several quick messages get one answer.
      insert into public.bot_jobs as j (thread_id, business_id, run_after) values (t.id, c.business_id, now() + interval '4 seconds')
      on conflict (thread_id) do update set version = j.version + 1, tries = 0, run_after = excluded.run_after;
      queued := true;
    elsif auto and p_direction = 'out' and not from_bot then
      perform public.bot_pause(t.id);
    end if;
  end if;
  return jsonb_build_object('filed', inserted > 0, 'thread_id', t.id, 'new_thread', is_new_thread,
    'business_id', c.business_id, 'connection_id', c.id, 'has_name', t.customer_name is not null, 'queued', queued);
end;
$$;

/** A person takes over: the bot is quiet in this chat until someone presses Resume or Mark done. */
create or replace function public.bot_pause(p_thread uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.inbox_threads t set bot_paused_at = coalesce(t.bot_paused_at, now()), bot_needs = null
  from public.businesses b where t.id = p_thread and b.id = t.business_id and b.bot_auto;
  if found then delete from public.bot_jobs where thread_id = p_thread; end if;
end;
$$;

/** Takes one due job: the given chat's, or the oldest one waiting. Two workers never get the same one. */
create or replace function public.bot_claim_job(p_thread uuid default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare j public.bot_jobs;
begin
  select * into j from public.bot_jobs
  where (p_thread is null or thread_id = p_thread) and run_after <= now() and (locked_until is null or locked_until < now())
  order by run_after limit 1 for update skip locked;
  if not found then return null; end if;
  update public.bot_jobs set lock_id = gen_random_uuid(), locked_until = now() + interval '3 minutes', tries = tries + 1
  where thread_id = j.thread_id returning * into j;
  return jsonb_build_object('thread_id', j.thread_id, 'business_id', j.business_id, 'lock_id', j.lock_id, 'version', j.version, 'tries', j.tries);
end;
$$;

/**
 * The last check before a reply leaves, in one step. 'go': the reply is marked as on its way. 'newer': the buyer
 * wrote again, think again. 'closed': over 24 hours. 'stop': a person took over, the bot is off, or the job is not ours.
 */
create or replace function public.bot_begin_send(p_thread uuid, p_lock uuid, p_version int, p_text text) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.inbox_threads; j public.bot_jobs;
begin
  select * into t from public.inbox_threads where id = p_thread for update;
  select * into j from public.bot_jobs where thread_id = p_thread for update;
  if t.id is null or j.thread_id is null or j.lock_id is distinct from p_lock or t.bot_paused_at is not null
    or not (select bot_auto from public.businesses where id = t.business_id) then return 'stop'; end if;
  if j.version <> p_version then return 'newer'; end if;
  if t.last_inbound_at is null or t.last_inbound_at < now() - interval '23 hours 58 minutes' then return 'closed'; end if;
  update public.inbox_threads set bot_sending = left(p_text, 4000) where id = p_thread;
  update public.bot_jobs set locked_until = now() + interval '3 minutes' where thread_id = p_thread;
  return 'go';
end;
$$;

/** Adds what the bot used this month. */
create or replace function public.bot_add_usage(p_business uuid, p_replies int, p_calls int, p_micros bigint) returns void
language sql security definer set search_path = '' as $$
  insert into public.bot_usage as u (business_id, month, replies, ai_calls, cost_micros)
  values (p_business, public.bot_month(), p_replies, p_calls, p_micros)
  on conflict (business_id, month) do update set replies = u.replies + excluded.replies, ai_calls = u.ai_calls + excluded.ai_calls,
    cost_micros = u.cost_micros + excluded.cost_micros;
$$;

/**
 * Ends one round. p_done: the messages now answered. p_retry (seconds) keeps the job for another try; the
 * "on its way" mark then stays unless p_clear says nothing was sent. Otherwise the order is kept too. Returns true when the job is still there: a retry, or a
 * buyer message that came in meanwhile.
 */
create or replace function public.bot_finish(
  p_thread uuid, p_lock uuid, p_version int, p_retry int default null, p_done uuid[] default '{}',
  p_order jsonb default null, p_order_done boolean default false, p_needs text default null,
  p_clear boolean default false
) returns boolean language plpgsql security definer set search_path = '' as $$
declare j public.bot_jobs;
begin
  perform 1 from public.inbox_threads where id = p_thread for update;
  select * into j from public.bot_jobs where thread_id = p_thread for update;
  if found and j.lock_id is distinct from p_lock then return false; end if;   -- another worker has it now
  update public.inbox_messages set bot_done = true where thread_id = p_thread and id = any (p_done);
  if p_retry is not null then
    if p_clear then update public.inbox_threads set bot_sending = null where id = p_thread; end if;
    if j.thread_id is null then return false; end if;
    update public.bot_jobs set lock_id = null, locked_until = null, run_after = greatest(run_after, now() + make_interval(secs => p_retry)) where thread_id = p_thread;
    return true;
  end if;
  update public.inbox_threads set
    bot_sending = null,
    -- A changed order is a new one to save.
    bot_order_ref = case when p_order is not null and p_order is distinct from bot_order then null else bot_order_ref end,
    bot_order = coalesce(p_order, bot_order),
    bot_order_done = case when p_order is null then bot_order_done else p_order_done end,
    bot_needs = case when bot_paused_at is null then coalesce(left(p_needs, 300), bot_needs) end,
    -- Shows in the menu's count when a person should look.
    unread = case when bot_paused_at is null and (p_needs is not null or (p_order_done and not bot_order_done)) then greatest(unread, 1) else unread end
  where id = p_thread;
  if j.thread_id is null then return false; end if;
  if j.version = p_version then
    delete from public.bot_jobs where thread_id = p_thread;
    return false;
  end if;
  update public.bot_jobs set lock_id = null, locked_until = null where thread_id = p_thread;
  return true;
end;
$$;

revoke execute on function public.bot_pause(uuid), public.bot_claim_job(uuid), public.bot_begin_send(uuid, uuid, int, text),
  public.bot_add_usage(uuid, int, int, bigint), public.bot_finish(uuid, uuid, int, int, uuid[], jsonb, boolean, text, boolean) from public, anon, authenticated;
grant execute on function public.bot_pause(uuid), public.bot_claim_job(uuid), public.bot_begin_send(uuid, uuid, int, text),
  public.bot_add_usage(uuid, int, int, bigint), public.bot_finish(uuid, uuid, int, int, uuid[], jsonb, boolean, text, boolean) to service_role;

-- The worker reads the shop's answers, prices and AI switch with the server's own key.
grant select on public.businesses, public.products, public.ai_settings to service_role;
