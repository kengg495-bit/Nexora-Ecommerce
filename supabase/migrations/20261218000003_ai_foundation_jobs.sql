-- =====================================================================
-- Phase 3: roles and the AI foundation.
--   * Finance role rights; a job for staff (encoder or creative).
--   * ai_settings: what each AI helper may do, per business ("Ask me first", "Do it and tell me", "Off").
--   * ai_runs: every AI call with its tokens, for cost limits and the owner's usage view.
--   * ai_actions: what the AI (or a step it started) wants a person to see or approve.
-- AI never writes numbers that drive profit; those stay in the SQL rules.
-- =====================================================================

-- ---------- 1. Finance rights ----------
-- Finance may do what staff may do (upload files, add expenses and orders) and also see money.
-- One change in has_role keeps every existing policy and function correct.
create or replace function public.has_role(p_business_id uuid, p_roles public.member_role[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.business_members m
    where m.business_id = p_business_id and m.user_id = (select auth.uid())
      and (m.role = any (p_roles) or (m.role = 'finance' and 'staff' = any (p_roles)))
  );
$$;

create or replace function public.can_see_money(p_business_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.has_role(p_business_id, '{owner,admin,finance,viewer,partner}');
$$;

-- ---------- 2. Staff jobs ----------
alter table public.business_members
  add column if not exists job text check (job in ('encoder', 'creative'));
alter table public.business_invites
  add column if not exists job text check (job in ('encoder', 'creative'));

-- Owner and admins set a staff member's job (the owner alone still changes roles).
create or replace function public.set_member_job(p_business_id uuid, p_user_id uuid, p_job text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role(p_business_id, '{owner,admin}') then
    raise exception 'only the owner or an admin can set jobs';
  end if;
  if p_job is not null and p_job not in ('encoder', 'creative') then
    raise exception 'unknown job';
  end if;
  update public.business_members set job = case when role = 'staff' then p_job end
  where business_id = p_business_id and user_id = p_user_id;
end;
$$;
revoke execute on function public.set_member_job(uuid, uuid, text) from public, anon;
grant execute on function public.set_member_job(uuid, uuid, text) to authenticated;

-- A job given in the invite carries over when it is accepted.
create or replace function public.accept_invite(p_token text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  inv public.business_invites;
  my_email text;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  select * into inv from public.business_invites where token = p_token for update;
  if not found then raise exception 'invite not found'; end if;
  if inv.accepted_at is not null then raise exception 'invite already used'; end if;
  if inv.expires_at < now() then raise exception 'invite expired'; end if;
  select email into my_email from auth.users where id = auth.uid();
  if lower(my_email) <> lower(inv.email) then
    raise exception 'this invite is for %', inv.email;
  end if;
  insert into public.business_members (business_id, user_id, role, job)
  values (inv.business_id, auth.uid(), inv.role, case when inv.role = 'staff' then inv.job end)
  on conflict (business_id, user_id) do update set role = excluded.role, job = excluded.job
    where public.business_members.role <> 'owner';
  update public.business_invites set accepted_at = now(), accepted_by = auth.uid() where id = inv.id;
  return inv.business_id;
end;
$$;

drop function if exists public.team_members(uuid);
create function public.team_members(p_business_id uuid)
returns table (user_id uuid, full_name text, email text, avatar_url text, role public.member_role, job text, joined_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.user_id, p.full_name, u.email::text, p.avatar_url, m.role, m.job, m.created_at
  from public.business_members m
  join auth.users u on u.id = m.user_id
  left join public.profiles p on p.id = m.user_id
  where m.business_id = p_business_id and public.is_member(p_business_id)
  order by m.created_at;
$$;
revoke execute on function public.team_members(uuid) from public, anon;
grant execute on function public.team_members(uuid) to authenticated;

-- ---------- 3. What each AI helper may do ----------
create table public.ai_settings (
  business_id  uuid not null references public.businesses (id) on delete cascade,
  agent        text not null check (agent ~ '^[a-z_]{2,40}$'),
  mode         text not null default 'ask' check (mode in ('ask', 'auto', 'off')),
  updated_by   uuid references auth.users (id) default auth.uid(),
  updated_at   timestamptz not null default now(),
  primary key (business_id, agent)
);
-- Topics the AI must always hand to a person, whatever the mode.
alter table public.businesses
  add column if not exists ai_handoff text[] not null default '{refunds,complaints,legal,threats}';

alter table public.ai_settings enable row level security;
create policy ai_settings_select on public.ai_settings for select to authenticated using (public.is_member(business_id));
create policy ai_settings_write on public.ai_settings for all to authenticated
  using (public.has_role(business_id, '{owner,admin}')) with check (public.has_role(business_id, '{owner,admin}'));
grant select, insert, update, delete on public.ai_settings to authenticated;
create trigger ai_settings_audit after insert or update or delete on public.ai_settings
  for each row execute function public.write_audit_log();

-- ---------- 4. Every AI call (usage and cost) ----------
create table public.ai_runs (
  id             uuid primary key default gen_random_uuid(),
  business_id    uuid not null references public.businesses (id) on delete cascade,
  user_id        uuid references auth.users (id) default auth.uid(),
  agent          text not null,
  model          text,
  ok             boolean not null default true,
  input_tokens   integer not null default 0 check (input_tokens >= 0),
  output_tokens  integer not null default 0 check (output_tokens >= 0),
  created_at     timestamptz not null default now()
);
create index ai_runs_business_month_idx on public.ai_runs (business_id, created_at);
alter table public.ai_runs enable row level security;
-- Members log their own runs; only the owner and admins read the usage.
create policy ai_runs_insert on public.ai_runs for insert to authenticated
  with check (public.has_role(business_id, '{owner,admin,staff}') and user_id = (select auth.uid()));
create policy ai_runs_select on public.ai_runs for select to authenticated using (public.has_role(business_id, '{owner,admin}'));
grant select, insert on public.ai_runs to authenticated;

-- AI calls used this calendar month (Manila time), readable by any member so the limit can be checked.
create or replace function public.ai_runs_this_month(p_business_id uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select case when public.is_member(p_business_id) then (
    select count(*)::int from public.ai_runs
    where business_id = p_business_id
      and created_at >= date_trunc('month', now() at time zone 'Asia/Manila') at time zone 'Asia/Manila')
  end;
$$;
revoke execute on function public.ai_runs_this_month(uuid) from public, anon;
grant execute on function public.ai_runs_this_month(uuid) to authenticated;

-- ---------- 5. AI feed and approvals ----------
-- status: needs_ok (waits for a person), done (AI did it; may be undone), info (for your information),
--         approved / rejected (a person decided), undone.
-- audience: who sees it. 'money' items are only for people who may see money.
create table public.ai_actions (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null references public.businesses (id) on delete cascade,
  agent         text not null,
  kind          text not null,
  status        text not null default 'needs_ok' check (status in ('needs_ok', 'done', 'info', 'approved', 'rejected', 'undone')),
  audience      text not null default 'team' check (audience in ('team', 'money')),
  title         text not null check (char_length(title) between 1 and 200),
  detail        text check (char_length(detail) <= 2000),
  why           text check (char_length(why) <= 2000),
  effect_centavos bigint,
  ref_table     text,
  ref_id        uuid,
  created_by    uuid references auth.users (id) default auth.uid(),
  created_at    timestamptz not null default now(),
  decided_by    uuid references auth.users (id),
  decided_at    timestamptz,
  decision_note text check (char_length(decision_note) <= 500)
);
create index ai_actions_business_status_idx on public.ai_actions (business_id, status, created_at desc);
create unique index ai_actions_open_ref_idx on public.ai_actions (business_id, kind, ref_id) where status = 'needs_ok';
alter table public.ai_actions enable row level security;
create policy ai_actions_select on public.ai_actions for select to authenticated
  using (public.is_member(business_id) and (audience = 'team' or public.can_see_money(business_id)));
create policy ai_actions_insert on public.ai_actions for insert to authenticated
  with check (public.has_role(business_id, '{owner,admin,staff}') and status in ('needs_ok', 'done', 'info'));
grant select, insert on public.ai_actions to authenticated;
create trigger ai_actions_audit after update on public.ai_actions
  for each row execute function public.write_audit_log();

-- Approve, reject or undo. Owner and admins decide everything; finance decides money items.
create or replace function public.decide_ai_action(p_id uuid, p_decision text, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare a public.ai_actions;
begin
  select * into a from public.ai_actions where id = p_id for update;
  if not found then raise exception 'not found'; end if;
  if not (public.has_role(a.business_id, '{owner,admin}')
          or (a.audience = 'money' and public.has_role(a.business_id, '{finance}'))) then
    raise exception 'not allowed to decide this';
  end if;
  if p_decision in ('approved', 'rejected') and a.status <> 'needs_ok' then
    raise exception 'already decided';
  elsif p_decision = 'undone' and a.status <> 'done' then
    raise exception 'only something the AI did can be undone';
  elsif p_decision not in ('approved', 'rejected', 'undone') then
    raise exception 'unknown decision';
  end if;
  update public.ai_actions
  set status = p_decision, decided_by = auth.uid(), decided_at = now(), decision_note = left(p_note, 500)
  where id = p_id;
end;
$$;
revoke execute on function public.decide_ai_action(uuid, text, text) from public, anon;
grant execute on function public.decide_ai_action(uuid, text, text) to authenticated;

-- Close a "needs your OK" item once the thing it asked for is done (e.g. the product got a cost).
create or replace function public.ai_actions_close_cost()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.unit_cost_centavos > 0 and coalesce(old.unit_cost_centavos, 0) = 0 then
    update public.ai_actions set status = 'approved', decided_by = auth.uid(), decided_at = now(),
      decision_note = 'Cost added'
    where business_id = new.business_id and kind = 'set_cost' and ref_id = new.id and status = 'needs_ok';
  end if;
  return new;
end;
$$;
create trigger products_close_cost_action after update of unit_cost_centavos on public.products
  for each row execute function public.ai_actions_close_cost();

-- ---------- 6. Encoding a new product asks the owner for its cost ----------
-- Wraps encode_order: after the order is saved, every product it created without a cost becomes
-- a "Needs your OK" item for people who see money.
create or replace function public.encode_order_with_followups(p_business_id uuid, p_order jsonb, p_items jsonb, p_agent text default 'order_encoder')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_order uuid;
  p record;
begin
  v_order := public.encode_order(p_business_id, p_order, p_items);
  for p in
    select pr.id, pr.name from public.order_items i join public.products pr on pr.id = i.product_id
    where i.order_id = v_order and pr.unit_cost_centavos = 0 and pr.created_at = now()  -- created in this same save
  loop
    insert into public.ai_actions (business_id, agent, kind, status, audience, title, detail, why, ref_table, ref_id)
    values (p_business_id, coalesce(nullif(p_agent, ''), 'order_encoder'), 'set_cost', 'needs_ok', 'money',
      left('Add the cost of ' || p.name, 200),
      'A new product was added while encoding order ' || (p_order ->> 'ref') || '.',
      'Profit for this product stays estimated until it has a cost per piece.', 'products', p.id)
    on conflict do nothing;
  end loop;
  return v_order;
end;
$$;
revoke execute on function public.encode_order_with_followups(uuid, jsonb, jsonb, text) from public, anon;
grant execute on function public.encode_order_with_followups(uuid, jsonb, jsonb, text) to authenticated;

-- ---------- 7. Finance may set product costs too ----------
create or replace function public.guard_unit_cost()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.unit_cost_centavos is not null and new.unit_cost_centavos <> 0
       and not public.has_role(new.business_id, '{owner,admin,finance}') then
      raise exception 'only the owner, an admin or finance can set costs';
    end if;
  elsif new.unit_cost_centavos is distinct from old.unit_cost_centavos
        and not public.has_role(new.business_id, '{owner,admin,finance}') then
    raise exception 'only the owner, an admin or finance can change costs';
  end if;
  return new;
end;
$$;
