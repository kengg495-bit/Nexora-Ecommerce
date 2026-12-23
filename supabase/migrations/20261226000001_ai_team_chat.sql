-- =====================================================================
-- Verity AI team chat: one group chat per business where people give the AI helpers
-- questions and jobs, and the helper that owns the topic answers.
--   * Everyone in the business reads the chat, but a money message (a question or answer
--     about profit, payouts or claims) is only visible to roles that can see money.
--   * Owner, admin, staff and finance can post (the same roles that may run the AI).
--   * A helper's reply is written by the server for the person who asked, so it must answer a
--     message that person posted in the last 10 minutes. Nobody edits or deletes messages.
-- =====================================================================

create table public.ai_chat_messages (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  -- 'user' for a person, else the helper's key (lib/ai/agents.ts)
  author      text not null check (author = 'user' or author in
                ('ask_verity', 'order_encoder', 'cod_risk', 'move_in', 'daily_brief', 'fee_watcher', 'money_recovery')),
  user_id     uuid references auth.users (id) on delete set null default auth.uid(),
  audience    text not null default 'team' check (audience in ('team', 'money')),
  body        text not null check (char_length(body) between 1 and 4000),
  link_label  text check (char_length(link_label) <= 60),
  link_path   text check (char_length(link_path) <= 200 and link_path ~ '^/[A-Za-z0-9/_?=&.-]*$'),
  reply_to    uuid references public.ai_chat_messages (id) on delete cascade,
  created_at  timestamptz not null default now(),
  check ((author = 'user') = (reply_to is null))
);
create index ai_chat_messages_business_idx on public.ai_chat_messages (business_id, created_at desc);
create index ai_chat_messages_reply_idx on public.ai_chat_messages (reply_to);

alter table public.ai_chat_messages enable row level security;

create policy ai_chat_select on public.ai_chat_messages for select to authenticated
  using (public.is_member(business_id) and (audience = 'team' or public.can_see_money(business_id)));

create policy ai_chat_insert on public.ai_chat_messages for insert to authenticated
  with check (
    public.has_role(business_id, '{owner,admin,staff}')
    and user_id = (select auth.uid())
    and (audience = 'team' or public.can_see_money(business_id))
    and (
      author = 'user'
      or exists (
        select 1 from public.ai_chat_messages q
        where q.id = ai_chat_messages.reply_to and q.business_id = ai_chat_messages.business_id
          and q.author = 'user' and q.user_id = (select auth.uid())
          and q.created_at > now() - interval '10 minutes'
      )
    )
  );

grant select, insert on public.ai_chat_messages to authenticated;
