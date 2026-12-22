-- Phase 5.8 fix: the Daily Brief job (service_role) must be able to write its log. Without these grants the
-- log stayed empty, so a second run on the same day would send the brief again.
grant select, insert, update on public.daily_brief_log to service_role;
