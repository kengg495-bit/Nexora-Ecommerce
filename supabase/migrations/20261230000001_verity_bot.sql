-- =====================================================================
-- Verity Bot: the shop's own answers (payment, shipping fee, delivery time, location, common questions).
-- Members read them; the existing rule on businesses lets only the owner and admins change them.
-- Safe to run more than once.
-- =====================================================================

alter table public.businesses
  add column if not exists bot_info jsonb
    check (bot_info is null or (jsonb_typeof(bot_info) = 'object' and char_length(bot_info::text) <= 20000));
