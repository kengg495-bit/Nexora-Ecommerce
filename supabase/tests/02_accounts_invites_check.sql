-- Phase 1 checks: profiles, create_business, invites, roles, last owner, waitlist.
-- Run after 00 (stub) and all migrations. Each check raises an error if it fails.
\set ON_ERROR_STOP on

-- New users: the profile is filled from sign-up data (Google gives name and picture).
insert into auth.users (id, email, raw_user_meta_data) values
  ('33333333-3333-3333-3333-333333333333', 'owner@luna.ph',  '{"full_name":"Kenneth Reyes","picture":"https://example.com/k.png"}'),
  ('44444444-4444-4444-4444-444444444444', 'maria@luna.ph',  '{"full_name":"Maria Santos"}'),
  ('55555555-5555-5555-5555-555555555555', 'stranger@x.ph',  '{}');
do $$ begin
  assert (select full_name from public.profiles where id = '33333333-3333-3333-3333-333333333333') = 'Kenneth Reyes', 'profile name from sign-up';
  assert (select avatar_url from public.profiles where id = '33333333-3333-3333-3333-333333333333') = 'https://example.com/k.png', 'profile photo from Google';
end $$;

set role authenticated;

-- Owner creates a business with setup answers.
set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
select public.create_business('  Luna Beauty PH ', 'Beauty and skincare', '{Shopee,"TikTok Shop"}', '300_1500') as bid \gset
set nx.bid = :'bid';
do $$ declare b public.businesses; begin
  select * into b from public.businesses where id = current_setting('nx.bid')::uuid;
  assert b.name = 'Luna Beauty PH', 'name is trimmed';
  assert b.channels = '{Shopee,"TikTok Shop"}', 'channels saved';
  assert b.plan = 'trial' and b.trial_ends_at > now() + interval '13 days', '14-day trial';
  assert (select role from public.business_members where business_id = b.id) = 'owner', 'creator is owner';
end $$;

-- Owner invites Maria as staff.
insert into public.business_invites (business_id, email, role) values (:'bid', 'Maria@Luna.ph', 'staff') returning token as tok \gset

-- Stranger cannot see invites or accept Maria's invite.
set request.jwt.claim.sub = '55555555-5555-5555-5555-555555555555';
do $$ begin
  assert (select count(*) from public.business_invites) = 0, 'stranger sees no invites';
  assert (select count(*) from public.businesses) = 0, 'stranger sees no businesses';
end $$;
\set ON_ERROR_STOP off
select public.accept_invite(:'tok');                       -- expect: this invite is for Maria@Luna.ph
insert into public.business_invites (business_id, email) values (:'bid', 'me@x.ph');  -- expect: RLS error
\set ON_ERROR_STOP on

-- Maria sees the preview, accepts, and becomes staff.
set request.jwt.claim.sub = '44444444-4444-4444-4444-444444444444';
select business_name, role, expired, accepted from public.invite_preview(:'tok');
select public.accept_invite(:'tok') = :'bid'::uuid as joined;
do $$ begin
  assert (select role from public.business_members where user_id = '44444444-4444-4444-4444-444444444444') = 'staff', 'Maria is staff';
  assert (select count(*) from public.profiles) = 2, 'Maria sees her own and the owner profile only';
  assert (select count(*) from public.audit_logs) = 0, 'staff cannot read the audit log';
  assert (select count(*) from public.business_invites) = 0, 'staff cannot see invites';
  assert (select count(*) from public.team_members(current_setting('nx.bid')::uuid)) = 2, 'staff sees the team list';
  assert (select email from public.team_members(current_setting('nx.bid')::uuid) where role = 'owner') = 'owner@luna.ph', 'team list has emails';
end $$;
\set ON_ERROR_STOP off
select public.accept_invite(:'tok');                       -- expect: invite already used
update public.business_members set role = 'owner' where user_id = '44444444-4444-4444-4444-444444444444';  -- expect: 0 rows (only owner manages team)
\set ON_ERROR_STOP on
do $$ begin
  assert (select role from public.business_members where user_id = '44444444-4444-4444-4444-444444444444') = 'staff', 'staff cannot promote self';
end $$;

-- The only owner cannot leave or demote themselves.
set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
\set ON_ERROR_STOP off
update public.business_members set role = 'admin' where user_id = '33333333-3333-3333-3333-333333333333';  -- expect: a business needs at least one owner
delete from public.business_members where user_id = '33333333-3333-3333-3333-333333333333';                -- expect: a business needs at least one owner
\set ON_ERROR_STOP on
do $$ begin
  assert (select count(*) from public.audit_logs where table_name in ('business_members', 'business_invites')) >= 3, 'owner reads team changes in the audit log';
end $$;

-- Waitlist: a clinic owner joins; only e-commerce can be created as a business.
set request.jwt.claim.sub = '55555555-5555-5555-5555-555555555555';
insert into public.waitlist (business_type, business_name, city, needs) values ('clinic', 'Lim Dental Care', 'Quezon City', '{Appointments}');
\set ON_ERROR_STOP off
insert into public.waitlist (business_type) values ('ecommerce');  -- expect: check constraint
\set ON_ERROR_STOP on
set request.jwt.claim.sub = '44444444-4444-4444-4444-444444444444';
do $$ begin
  assert (select count(*) from public.waitlist) = 0, 'waitlist rows are private';
end $$;

-- Deleting the business still works (cascade is not blocked by the owner rule).
set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
delete from public.businesses where id = :'bid';
do $$ begin
  assert (select count(*) from public.business_members) = 0, 'members removed with the business';
end $$;
select 'accounts checks passed' as result;
