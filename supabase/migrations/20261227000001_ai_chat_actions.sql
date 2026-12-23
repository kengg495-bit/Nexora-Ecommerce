-- =====================================================================
-- Team chat jobs with an Approve card.
-- A helper's reply may carry one job it prepared (save an order, mark an order Confirmed,
-- mark a claim Filed). Nothing happens until a person presses Approve; the job then runs as
-- that person, so the usual rules (roles, row security) still decide what is allowed.
--   pending  -> done       (Approve, the job ran)
--   pending  -> dismissed  (Dismiss)
--   done     -> pending    (the job could not finish: only the person who approved, within 5 minutes)
--   'result' writes what happened on a done card (the person who approved, within 5 minutes)
-- =====================================================================

alter table public.ai_chat_messages
  add column if not exists action        text check (action in ('save_order', 'mark_confirmed', 'file_claim')),
  add column if not exists action_data   jsonb check (pg_column_size(action_data) <= 20000),
  add column if not exists action_status text check (action_status in ('pending', 'done', 'dismissed')),
  add column if not exists action_result text check (char_length(action_result) <= 500),
  add column if not exists decided_by    uuid references auth.users (id) on delete set null,
  add column if not exists decided_at    timestamptz;

-- A job is born pending, with a helper, and only with its data.
alter table public.ai_chat_messages drop constraint if exists ai_chat_messages_action_shape;
alter table public.ai_chat_messages add constraint ai_chat_messages_action_shape check (
  (action is null and action_data is null and action_status is null)
  or (action is not null and action_data is not null and action_status is not null and author <> 'user')
);

-- New rows cannot arrive already approved.
drop policy if exists ai_chat_insert on public.ai_chat_messages;
create policy ai_chat_insert on public.ai_chat_messages for insert to authenticated
  with check (
    public.has_role(business_id, '{owner,admin,staff}')
    and user_id = (select auth.uid())
    and (audience = 'team' or public.can_see_money(business_id))
    and (action_status is null or action_status = 'pending')
    and decided_by is null and decided_at is null and action_result is null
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

/** Approve, dismiss or reopen a job card. Returns true when the card changed. */
create or replace function public.ai_chat_set_action(p_id uuid, p_status text, p_result text default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare m public.ai_chat_messages;
begin
  select * into m from public.ai_chat_messages where id = p_id for update;
  if not found or m.action is null then raise exception 'not found'; end if;
  -- Only people who can see the card, and may do the job, decide it.
  if not (public.is_member(m.business_id) and (m.audience = 'team' or public.can_see_money(m.business_id))) then
    raise exception 'not found';
  end if;
  if m.action = 'file_claim' then
    if not public.has_role(m.business_id, '{owner,admin,finance}') then raise exception 'not allowed'; end if;
  elsif not public.has_role(m.business_id, '{owner,admin,staff}') then
    raise exception 'not allowed';
  end if;

  if p_status in ('done', 'dismissed') then
    if m.action_status <> 'pending' then return false; end if;
    update public.ai_chat_messages
      set action_status = p_status, decided_by = auth.uid(), decided_at = now(), action_result = left(p_result, 500)
      where id = p_id;
    return true;
  elsif p_status = 'result' then
    -- After the job ran: the person who approved writes what happened.
    if m.action_status <> 'done' or m.decided_by is distinct from auth.uid() or m.decided_at < now() - interval '5 minutes' then
      return false;
    end if;
    update public.ai_chat_messages set action_result = left(p_result, 500) where id = p_id;
    return true;
  elsif p_status = 'pending' then
    if m.action_status <> 'done' or m.decided_by is distinct from auth.uid() or m.decided_at < now() - interval '5 minutes' then
      return false;
    end if;
    update public.ai_chat_messages
      set action_status = 'pending', decided_by = null, decided_at = null, action_result = left(p_result, 500)
      where id = p_id;
    return true;
  end if;
  raise exception 'unknown status';
end;
$$;
revoke execute on function public.ai_chat_set_action(uuid, text, text) from public, anon;
grant execute on function public.ai_chat_set_action(uuid, text, text) to authenticated;
