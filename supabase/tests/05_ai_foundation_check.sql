-- Phase 3 checks: finance role, staff jobs, AI settings, AI usage log, AI feed and approvals.
-- Run after 04 (reuses Sun Skin: owner 6666…, staff 7777…, partner 8888…).
\set ON_ERROR_STOP on
insert into auth.users (id, email, raw_user_meta_data) values
  ('99999999-9999-9999-9999-999999999999', 'finance@sun.ph', '{"full_name":"Dina Finance"}');
set role authenticated;
set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';
select id as bid from public.businesses where name = 'Sun Skin' \gset
set nx.bid = :'bid';
insert into public.business_members (business_id, user_id, role) values (:'bid', '99999999-9999-9999-9999-999999999999', 'finance');

-- Owner gives the staff member a job and sets the AI rules.
do $$ declare b uuid := current_setting('nx.bid')::uuid; begin
  perform public.set_member_job(b, '77777777-7777-7777-7777-777777777777', 'encoder');
  perform public.set_member_job(b, '99999999-9999-9999-9999-999999999999', 'creative'); -- not staff: ignored
  assert (select job from public.team_members(b) where user_id = '77777777-7777-7777-7777-777777777777') = 'encoder', 'staff job set';
  assert (select job from public.team_members(b) where user_id = '99999999-9999-9999-9999-999999999999') is null, 'only staff get a job';
  insert into public.ai_settings (business_id, agent, mode) values (b, 'order_encoder', 'auto');
end $$;

-- Finance sees money, may upload and add expenses, cannot manage the team or AI rules.
set request.jwt.claim.sub = '99999999-9999-9999-9999-999999999999';
do $$ declare b uuid := current_setting('nx.bid')::uuid; begin
  assert public.can_see_money(b), 'finance sees money';
  assert (select count(*) from public.order_profit) > 0, 'finance reads profit';
  insert into public.expenses (business_id, category, amount_centavos, expense_date, description)
  values (b, 'packaging', 50000, '2026-12-18', 'Bubble wrap');
  begin
    perform public.set_member_job(b, '77777777-7777-7777-7777-777777777777', null);
    raise exception 'finance set a job';
  exception when raise_exception then if sqlerrm = 'finance set a job' then raise; end if;
  end;
  begin
    insert into public.ai_settings (business_id, agent, mode) values (b, 'daily_brief', 'off');
    raise exception 'finance changed AI rules';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Staff encode with a new product: the owner is asked for its cost; staff never see that item.
set request.jwt.claim.sub = '77777777-7777-7777-7777-777777777777';
do $$ declare b uuid := current_setting('nx.bid')::uuid; begin
  assert not public.can_see_money(b), 'staff still cannot see money';
  assert (select mode from public.ai_settings where business_id = b and agent = 'order_encoder') = 'auto', 'staff read AI rules';
  perform public.encode_order_with_followups(b, '{"ref":"ENC-10","payment":"cod","customer_name":"Rey","customer_phone":"09181112222","address":"1 Rizal Ave"}',
    '[{"product":"Aloe Gel","qty":1,"unit_price":15000},{"product":"Lip Tint","qty":1,"unit_price":25000}]');
  assert (select count(*) from public.ai_actions where business_id = b) = 0, 'money items hidden from staff';
  insert into public.ai_runs (business_id, agent, model, input_tokens, output_tokens) values (b, 'order_encoder', 'test', 1200, 300);
  assert public.ai_runs_this_month(b) = 1, 'run counted';
  assert (select count(*) from public.ai_runs) = 0, 'staff cannot read usage';
  begin
    perform public.decide_ai_action((select gen_random_uuid()), 'approved');
    raise exception 'staff decided';
  exception when raise_exception then if sqlerrm = 'staff decided' then raise; end if;
  end;
end $$;

-- Finance sees the cost request (Aloe Gel only: Lip Tint existed before); the owner adds the cost and it closes.
set request.jwt.claim.sub = '99999999-9999-9999-9999-999999999999';
do $$ declare b uuid := current_setting('nx.bid')::uuid; begin
  assert (select count(*) from public.ai_actions where status = 'needs_ok') = 1, 'one cost request: ' || (select string_agg(title, ', ') from public.ai_actions);
  assert (select title from public.ai_actions) = 'Add the cost of Aloe Gel', 'request title';
  -- Finance adds the cost; the request closes by itself.
  update public.products set unit_cost_centavos = 4000 where business_id = b and name = 'Aloe Gel';
  assert (select status from public.ai_actions where kind = 'set_cost') = 'approved', 'adding the cost closes the request';
end $$;
set request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';
do $$ declare b uuid := current_setting('nx.bid')::uuid; a uuid; begin
  -- A "done" item can be undone once; a decided item cannot be decided again.
  insert into public.ai_actions (business_id, agent, kind, status, title) values (b, 'order_encoder', 'note', 'done', 'Filled 3 orders') returning id into a;
  perform public.decide_ai_action(a, 'undone');
  begin
    perform public.decide_ai_action(a, 'approved');
    raise exception 'decided twice';
  exception when raise_exception then if sqlerrm = 'decided twice' then raise; end if;
  end;
  assert (select count(*) from public.ai_runs) = 1, 'owner reads usage';
end $$;

reset role;
select 'phase 3 ai checks passed';
