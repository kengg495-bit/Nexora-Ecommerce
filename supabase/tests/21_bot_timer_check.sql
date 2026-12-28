-- Bot timer checks. Run after 20 (reuses its chat, bot-buyer). pg_net and Vault do not exist here, so small
-- stand-ins note what would be called. Fake data only.
\set ON_ERROR_STOP on
create schema vault;
create table vault.decrypted_secrets (name text, decrypted_secret text);
create schema net;
create table net.calls (url text, headers jsonb);
create function net.http_get(url text, headers jsonb, timeout_milliseconds int) returns bigint language sql as $$ insert into net.calls values (url, headers); select 1::bigint $$;

do $$ declare t uuid; b uuid; begin
  delete from public.bot_jobs;
  assert public.bot_wake() = 'nothing', 'no job: nothing to do';
  select id, business_id into t, b from public.inbox_threads where external_user_id = 'bot-buyer';
  insert into public.bot_jobs (thread_id, business_id, run_after) values (t, b, now() - interval '10 seconds');
  assert public.bot_wake() = 'nothing', 'a job that is only just due belongs to the usual worker';
  update public.bot_jobs set run_after = now() - interval '2 minutes', locked_until = now() + interval '1 minute';
  assert public.bot_wake() = 'nothing', 'a worker has it';
  update public.bot_jobs set locked_until = now() - interval '1 second';
  assert public.bot_wake() = 'no key', 'without the key it calls nobody';
  assert not exists (select 1 from net.calls), 'nothing was called so far';
  insert into vault.decrypted_secrets values ('cron_secret', E' fake-key\n');
  assert public.bot_wake() = 'called', 'a stuck chat wakes the bot';
  assert (select count(*) = 1 and max(url) like 'https://%/api/cron/bot' and max(headers ->> 'Authorization') = 'Bearer fake-key' from net.calls), 'the right address and key';
  delete from public.bot_jobs;
end $$;

-- Nobody but the database's own timer may start it.
do $$ begin
  assert not has_function_privilege('authenticated', 'public.bot_wake()', 'execute') and not has_function_privilege('anon', 'public.bot_wake()', 'execute')
    and not has_function_privilege('service_role', 'public.bot_wake()', 'execute'), 'only the timer';
end $$;
drop schema net cascade;
drop schema vault cascade;

select 'bot timer checks passed';
