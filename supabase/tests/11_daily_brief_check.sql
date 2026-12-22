-- Phase 5.8 checks: the daily brief goes to owners, admins and finance only, reads the numbers as that member,
-- is sent once a day, can be turned off, and its functions are closed to signed-in users.
-- Run after 10 (reuses Sun Skin: owner 6666…, staff 7777…, partner 8888…, finance 9999…). Fake data only.
\set ON_ERROR_STOP on
select id as bid from public.businesses where name = 'Sun Skin' \gset
set nx.bid = :'bid';
set request.jwt.claim.sub = '';

-- The daily job (service_role)
set role service_role;
do $$ declare b uuid := current_setting('nx.bid')::uuid; d jsonb; refused boolean := false; begin
  assert exists (select 1 from public.daily_brief_recipients(current_date) where business_id = b and user_id = '66666666-6666-6666-6666-666666666666'), 'owner gets the brief';
  assert exists (select 1 from public.daily_brief_recipients(current_date) where business_id = b and user_id = '99999999-9999-9999-9999-999999999999'), 'finance gets the brief';
  assert not exists (select 1 from public.daily_brief_recipients(current_date) where business_id = b
                     and user_id in ('77777777-7777-7777-7777-777777777777', '88888888-8888-8888-8888-888888888888')), 'staff and partner do not';

  d := public.daily_brief_data(b, '66666666-6666-6666-6666-666666666666', current_date - 1);
  assert d ? 'delivered_sales' and d ? 'estimated_profit' and d ? 'late_to_ship' and d ? 'losers', 'brief has its numbers: ' || d::text;
  assert (d ->> 'to_claim_count')::int > 0 and (d ->> 'to_claim')::bigint > 0, 'money to claim is counted: ' || d::text;

  begin
    perform public.daily_brief_data(b, '77777777-7777-7777-7777-777777777777', current_date - 1);
  exception when others then refused := true;
  end;
  assert refused, 'no brief data for staff';
end $$;
reset role;

-- Sent once: the job writes its log as service_role (insert, then update like its upsert),
-- and a second run the same day skips the owner
set role service_role;
insert into public.daily_brief_log (business_id, user_id, brief_day, status)
values (:'bid', '66666666-6666-6666-6666-666666666666', current_date, 'failed')
on conflict (business_id, user_id, brief_day) do update set status = excluded.status;
insert into public.daily_brief_log (business_id, user_id, brief_day, status)
values (:'bid', '66666666-6666-6666-6666-666666666666', current_date, 'sent')
on conflict (business_id, user_id, brief_day) do update set status = excluded.status;
do $$ begin
  assert not exists (select 1 from public.daily_brief_recipients(current_date) where user_id = '66666666-6666-6666-6666-666666666666'
                     and business_id = current_setting('nx.bid')::uuid), 'not sent twice in a day';
end $$;
reset role;

-- Signed-in members cannot use the job's functions or read the log, and can turn their own email off
set role authenticated;
set request.jwt.claim.sub = '99999999-9999-9999-9999-999999999999';
do $$ declare b uuid := current_setting('nx.bid')::uuid; blocked int := 0; begin
  begin perform public.daily_brief_recipients(current_date); exception when insufficient_privilege then blocked := blocked + 1; end;
  begin perform public.daily_brief_data(b, '99999999-9999-9999-9999-999999999999', current_date); exception when insufficient_privilege then blocked := blocked + 1; end;
  begin perform 1 from public.daily_brief_log; exception when insufficient_privilege then blocked := blocked + 1; end;
  assert blocked = 3, 'job functions and log closed to members: ' || blocked;
  perform public.set_daily_brief(b, false);
end $$;
reset role;
do $$ begin
  assert (select daily_brief from public.business_members where business_id = current_setting('nx.bid')::uuid
          and user_id = '99999999-9999-9999-9999-999999999999') = false, 'finance turned the email off';
  assert (select daily_brief from public.business_members where business_id = current_setting('nx.bid')::uuid
          and user_id = '66666666-6666-6666-6666-666666666666'), 'the owner still gets it';
end $$;

select 'daily brief checks passed';
