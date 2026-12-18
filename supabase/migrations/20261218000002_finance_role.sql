-- Finance role: sees money (costs, profit, remittances, ad spend) and uploads reports and expenses.
-- Cannot manage the team or settings. Kept in its own file: a new enum value must be committed
-- before other statements can use it.
alter type public.member_role add value if not exists 'finance';
