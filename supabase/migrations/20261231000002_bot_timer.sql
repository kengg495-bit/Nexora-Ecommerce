-- =====================================================================
-- A timer for the bot: every minute the database looks for chats whose turn was missed (the server stopped
-- halfway) and, only when there is one, calls GET /api/cron/bot. A quiet minute calls nothing.
-- The key comes from Supabase Vault (a locked box for secrets): a secret named cron_secret, the same text as
-- CRON_SECRET in Vercel. The owner types it there. Without it the timer does nothing.
-- Where pg_cron does not exist (the test databases) only the function is made. Safe to run more than once.
-- =====================================================================

/** Calls the bot's job route when a chat has been waiting too long. Says what it did: 'nothing', 'no key' or 'called'. */
create or replace function public.bot_wake() returns text language plpgsql security definer set search_path = '' as $$
declare key text;
begin
  -- 45 seconds late: a worker that is still busy, or waiting to try again, is left alone.
  if not exists (select 1 from public.bot_jobs where run_after < now() - interval '45 seconds' and (locked_until is null or locked_until < now())) then
    return 'nothing';
  end if;
  select decrypted_secret into key from vault.decrypted_secrets where name = 'cron_secret';
  key := btrim(key, E' \t\r\n');   -- a pasted key may bring a space or a line break
  if coalesce(key, '') = '' then return 'no key'; end if;
  perform net.http_get(url := 'https://verity-web-seven.vercel.app/api/cron/bot', headers := jsonb_build_object('Authorization', 'Bearer ' || key),
    timeout_milliseconds := 5000);
  return 'called';
end;
$$;
revoke execute on function public.bot_wake() from public, anon, authenticated, service_role;

do $do$ begin
  if not exists (select 1 from pg_available_extensions where name = 'pg_cron')
    or not exists (select 1 from pg_available_extensions where name = 'pg_net') then
    raise notice 'no pg_cron or pg_net here: the timer is not set';
    return;
  end if;
  create extension if not exists pg_cron;
  create extension if not exists pg_net with schema extensions;
  -- The same name again replaces the job, so there is only ever one of each.
  perform cron.schedule('verity-bot-timer', '* * * * *', 'select public.bot_wake()');
  -- Each run leaves a line in the timer's own log: keep a week.
  perform cron.schedule('verity-bot-timer-log', '17 19 * * *', $job$delete from cron.job_run_details where end_time < now() - interval '7 days'
    and jobid in (select jobid from cron.job where jobname like 'verity-bot-timer%')$job$);
end $do$;
