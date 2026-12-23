-- =====================================================================
-- Meta inbox: Messenger and Instagram chats inside Verity (docs/META_INBOX_PLAN.md).
--   channel_connections  a connected Facebook Page or Instagram account (members read)
--   channel_tokens       its access token, encrypted by the app (nobody but the server reads it)
--   inbox_threads        one buyer's conversation on one connection
--   inbox_messages       every message in and out
-- Messages arrive from Meta's webhook and leave through the Send API, both on the server with the
-- secret key, so members only read here and change a thread's status, unread count and owner.
-- =====================================================================

create table public.channel_connections (
  id             uuid primary key default gen_random_uuid(),
  business_id    uuid not null references public.businesses (id) on delete cascade,
  platform       text not null check (platform in ('facebook', 'instagram')),
  external_id    text not null check (char_length(external_id) between 1 and 64),   -- Page ID or Instagram account ID
  page_id        text not null check (char_length(page_id) between 1 and 64),       -- the Facebook Page whose token is used
  name           text not null check (char_length(name) between 1 and 200),
  status         text not null default 'active' check (status in ('active', 'error', 'disconnected')),
  last_error     text check (char_length(last_error) <= 500),
  connected_by   uuid references auth.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  last_event_at  timestamptz,
  -- A Page belongs to one business at a time, so a buyer's message is never filed twice.
  unique (platform, external_id)
);
create index channel_connections_business on public.channel_connections (business_id);

create table public.channel_tokens (
  connection_id  uuid primary key references public.channel_connections (id) on delete cascade,
  token_cipher   text not null check (char_length(token_cipher) <= 4000),
  updated_at     timestamptz not null default now()
);

create table public.inbox_threads (
  id                uuid primary key default gen_random_uuid(),
  business_id       uuid not null references public.businesses (id) on delete cascade,
  connection_id     uuid not null references public.channel_connections (id) on delete cascade,
  external_user_id  text not null check (char_length(external_user_id) between 1 and 64),   -- the buyer's ID for this Page
  customer_name     text check (char_length(customer_name) <= 200),
  status            text not null default 'open' check (status in ('open', 'done')),
  unread            int not null default 0 check (unread between 0 and 100000),
  assigned_to       uuid references auth.users (id) on delete set null,
  last_message_at   timestamptz not null default now(),
  last_inbound_at   timestamptz,   -- Meta's 24-hour reply window starts here
  last_preview      text check (char_length(last_preview) <= 200),
  created_at        timestamptz not null default now(),
  unique (connection_id, external_user_id)
);
create index inbox_threads_list on public.inbox_threads (business_id, last_message_at desc);

create table public.inbox_messages (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  thread_id    uuid not null references public.inbox_threads (id) on delete cascade,
  direction    text not null check (direction in ('in', 'out')),
  external_id  text unique check (char_length(external_id) <= 200),   -- Meta's message ID: the same message is filed once
  body         text not null default '' check (char_length(body) <= 4000),
  attachments  jsonb not null default '[]' check (pg_column_size(attachments) <= 20000),
  sent_by      uuid references auth.users (id) on delete set null,   -- null: the buyer, or the Page from another app
  by_ai        boolean not null default false,                         -- the Chat Responder drafted it
  created_at   timestamptz not null default now()
);
create index inbox_messages_thread on public.inbox_messages (thread_id, created_at);

-- ---------- Row security ----------
alter table public.channel_connections enable row level security;
alter table public.channel_tokens enable row level security;
alter table public.inbox_threads enable row level security;
alter table public.inbox_messages enable row level security;

-- Buyer chats hold names, phones and addresses: the people who work orders see them; viewers and partners do not.
create policy channel_connections_select on public.channel_connections for select to authenticated
  using (public.has_role(business_id, '{owner,admin,staff}'));
create policy inbox_threads_select on public.inbox_threads for select to authenticated
  using (public.has_role(business_id, '{owner,admin,staff}'));
create policy inbox_threads_update on public.inbox_threads for update to authenticated
  using (public.has_role(business_id, '{owner,admin,staff}'))
  with check (public.has_role(business_id, '{owner,admin,staff}'));
create policy inbox_messages_select on public.inbox_messages for select to authenticated
  using (public.has_role(business_id, '{owner,admin,staff}'));
-- channel_tokens: no policy at all, so no member can read a token.

revoke all on public.channel_connections, public.channel_tokens, public.inbox_threads, public.inbox_messages from anon, authenticated;
grant select on public.channel_connections, public.inbox_threads, public.inbox_messages to authenticated;
grant update (status, unread, assigned_to) on public.inbox_threads to authenticated;
grant select, insert, update, delete on public.channel_connections, public.channel_tokens, public.inbox_threads, public.inbox_messages to service_role;

-- ---------- Filing one message (server only) ----------
/**
 * Files one message from Meta's webhook, or one the server just sent. Finds or makes the buyer's thread,
 * skips a message already filed, and keeps the thread's preview, unread count and reply window current.
 * Returns the thread, whether it is new, and whether the message was new.
 */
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

  insert into public.inbox_messages (business_id, thread_id, direction, external_id, body, attachments, sent_by, by_ai, created_at)
  values (c.business_id, t.id, p_direction, nullif(p_external_id, ''), left(coalesce(p_body, ''), 4000),
          coalesce(p_attachments, '[]'), p_sent_by, p_by_ai, p_at)
  on conflict (external_id) do nothing;
  get diagnostics inserted = row_count;

  if inserted > 0 then
    update public.inbox_threads set
      last_message_at = greatest(last_message_at, p_at),
      last_preview = preview,
      last_inbound_at = case when p_direction = 'in' then greatest(coalesce(last_inbound_at, p_at), p_at) else last_inbound_at end,
      unread = case when p_direction = 'in' then least(unread + 1, 100000) else 0 end,
      status = case when p_direction = 'in' then 'open' else status end
    where id = t.id;
    update public.channel_connections set last_event_at = now(), status = 'active', last_error = null where id = c.id and p_direction = 'in';
  end if;
  return jsonb_build_object('filed', inserted > 0, 'thread_id', t.id, 'new_thread', is_new_thread,
    'business_id', c.business_id, 'connection_id', c.id, 'has_name', t.customer_name is not null);
end;
$$;
revoke execute on function public.inbox_record_message(text, text, text, text, text, text, jsonb, timestamptz, uuid, boolean) from public, anon, authenticated;
grant execute on function public.inbox_record_message(text, text, text, text, text, text, jsonb, timestamptz, uuid, boolean) to service_role;
