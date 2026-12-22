-- =====================================================================
-- Fix: an owner could not delete a business that had orders with products.
--
-- order_items -> products, and orders / ad_spend / expenses -> data_imports, had no delete rule.
-- When a business is deleted, all of these rows go in one statement, but Postgres checked the
-- product (or upload) right away and found order lines still pointing at it, so the whole
-- delete failed ("Key is still referenced from table order_items").
--
-- Now these checks wait until the end of the transaction. Deleting a business works, because by
-- then the order lines are gone too. Deleting one product that orders still use is still refused,
-- the same as before, only at the end of the transaction instead of at once.
-- Safe to run more than once.
-- =====================================================================

do $$
declare c record;
begin
  for c in
    select con.conname, rel.relname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_class ref on ref.oid = con.confrelid
    join pg_namespace n on n.oid = rel.relnamespace
    where con.contype = 'f' and n.nspname = 'public'
      and con.confdeltype = 'a' -- "no action"
      and (rel.relname, ref.relname) in (('order_items', 'products'), ('orders', 'data_imports'),
                                         ('ad_spend', 'data_imports'), ('expenses', 'data_imports'))
  loop
    execute format('alter table public.%I alter constraint %I deferrable initially deferred', c.relname, c.conname);
  end loop;
end $$;
