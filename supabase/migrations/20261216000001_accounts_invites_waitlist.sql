-- =====================================================================
-- Phase 1: accounts, business setup, invites, waitlist
-- Run on a development Supabase project first. Production only after Kenneth approves.
-- Builds on 20261211000001_init_schema.sql.
-- =====================================================================

-- ---------- 1. Partner role (co-owner who reads everything, changes nothing) ----------
-- Added here and not used in this file, because a new enum value
-- cannot be used in the same transaction that adds it.
alter type public.member_role add value if not exists 'partner';

create type public.business_type as enum ('ecommerce', 'logistics', 'clinic', 'real_estate');

-- ---------- 2. Profiles: name and photo for every signed-in user ----------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text check (char_length(full_name) <= 120),
  avatar_url  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();

-- Fill the profile when someone signs up (Google gives full_name and avatar_url; email sign-up sends full_name).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'), 120),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- True when the signed-in user and p_user share at least one business.
create or replace function public.shares_business(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.business_members a
    join public.business_members b on b.business_id = a.business_id
    where a.user_id = (select auth.uid()) and b.user_id = p_user
  );
$$;

alter table public.profiles enable row level security;
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.shares_business(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- ---------- 3. Business setup details (from the sign-up form) ----------
alter table public.businesses
  add column business_type public.business_type not null default 'ecommerce',
  add column category text check (char_length(category) <= 60),
  add column channels text[] not null default '{}',
  add column monthly_orders_band text check (monthly_orders_band in ('under_300', '300_1500', '1500_5000', 'over_5000')),
  add column plan text not null default 'trial' check (plan in ('trial', 'starter', 'growth', 'pro', 'enterprise')),
  add column trial_ends_at timestamptz default (now() + interval '14 days');

-- Replace create_business(text) with a version that saves the setup answers.
-- Only e-commerce is open; other types go to the waitlist.
drop function public.create_business(text);
create or replace function public.create_business(
  p_name text,
  p_category text default null,
  p_channels text[] default '{}',
  p_monthly_orders_band text default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  new_id uuid;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  if char_length(coalesce(trim(p_name), '')) = 0 then
    raise exception 'business name is required';
  end if;
  insert into public.businesses (name, created_by, business_type, category, channels, monthly_orders_band)
  values (trim(p_name), auth.uid(), 'ecommerce', p_category, coalesce(p_channels, '{}'), p_monthly_orders_band)
  returning id into new_id;
  insert into public.business_members (business_id, user_id, role) values (new_id, auth.uid(), 'owner');
  return new_id;
end;
$$;
revoke execute on function public.create_business(text, text, text[], text) from public, anon;
grant execute on function public.create_business(text, text, text[], text) to authenticated;

-- ---------- 4. Never leave a business without an owner ----------
create or replace function public.keep_one_owner()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.role = 'owner'
     and (tg_op = 'DELETE' or new.role <> 'owner')
     and not exists (
       select 1 from public.business_members m
       where m.business_id = old.business_id and m.role = 'owner' and m.user_id <> old.user_id
     )
     and exists (select 1 from public.businesses b where b.id = old.business_id) then
    raise exception 'a business needs at least one owner';
  end if;
  return coalesce(new, old);
end;
$$;
create trigger members_keep_one_owner before update or delete on public.business_members
  for each row execute function public.keep_one_owner();

-- ---------- 5. Invites: owner invites someone by email with a role ----------
create table public.business_invites (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  email        text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role         public.member_role not null default 'staff' check (role <> 'owner'),
  token        text not null unique default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')),
  invited_by   uuid references auth.users (id) default auth.uid(),
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null default (now() + interval '7 days'),
  accepted_at  timestamptz,
  accepted_by  uuid references auth.users (id)
);
create unique index business_invites_open_email_idx on public.business_invites (business_id, lower(email)) where accepted_at is null;
create trigger invites_audit after insert or update or delete on public.business_invites
  for each row execute function public.write_audit_log();

alter table public.business_invites enable row level security;
create policy invites_select on public.business_invites for select to authenticated using (public.has_role(business_id, '{owner}'));
create policy invites_insert on public.business_invites for insert to authenticated with check (public.has_role(business_id, '{owner}'));
create policy invites_delete on public.business_invites for delete to authenticated using (public.has_role(business_id, '{owner}'));
grant select, insert, delete on public.business_invites to authenticated;

-- What the invite page shows before accepting: business name and role, nothing else.
create or replace function public.invite_preview(p_token text)
returns table (business_name text, role public.member_role, email text, expired boolean, accepted boolean)
language sql stable security definer set search_path = '' as $$
  select b.name, i.role, i.email, i.expires_at < now(), i.accepted_at is not null
  from public.business_invites i join public.businesses b on b.id = i.business_id
  where i.token = p_token;
$$;

-- Accept: the signed-in user's email must match the invite.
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
  insert into public.business_members (business_id, user_id, role)
  values (inv.business_id, auth.uid(), inv.role)
  on conflict (business_id, user_id) do update set role = excluded.role
    where public.business_members.role <> 'owner';
  update public.business_invites set accepted_at = now(), accepted_by = auth.uid() where id = inv.id;
  return inv.business_id;
end;
$$;
revoke execute on function public.invite_preview(text), public.accept_invite(text) from public, anon;
grant execute on function public.invite_preview(text), public.accept_invite(text) to authenticated;

-- ---------- 6. Waitlist for business types that are not open yet ----------
create table public.waitlist (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade default auth.uid(),
  business_type  public.business_type not null check (business_type <> 'ecommerce'),
  business_name  text check (char_length(business_name) <= 120),
  city           text check (char_length(city) <= 80),
  needs          text[] not null default '{}',
  created_at     timestamptz not null default now()
);
alter table public.waitlist enable row level security;
create policy waitlist_select on public.waitlist for select to authenticated using (user_id = (select auth.uid()));
create policy waitlist_insert on public.waitlist for insert to authenticated with check (user_id = (select auth.uid()));
create policy waitlist_delete on public.waitlist for delete to authenticated using (user_id = (select auth.uid()));
grant select, insert, delete on public.waitlist to authenticated;

-- ---------- 7. Team list with names and emails (members only) ----------
create or replace function public.team_members(p_business_id uuid)
returns table (user_id uuid, full_name text, email text, avatar_url text, role public.member_role, joined_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.user_id, p.full_name, u.email::text, p.avatar_url, m.role, m.created_at
  from public.business_members m
  join auth.users u on u.id = m.user_id
  left join public.profiles p on p.id = m.user_id
  where m.business_id = p_business_id and public.is_member(p_business_id)
  order by m.created_at;
$$;
revoke execute on function public.team_members(uuid) from public, anon;
grant execute on function public.team_members(uuid) to authenticated;

-- ---------- 8. Grants for the new tables ----------
grant select, update on public.profiles to authenticated;
revoke all on public.profiles, public.business_invites, public.waitlist from anon;
