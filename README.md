# Nexora Ecommerce

COD-aware profit intelligence for Philippine online sellers. Nexora tracks what an order really earns after cash on delivery fees, returns to sender (RTS), courier remittances and marketplace payouts.

## Status

Planning stage. The Supabase files in this repo are **plans only** and have not been run against any Supabase project.

## What's here

- `supabase/migrations/20261211000001_init_schema.sql`: multi-tenant tables, row level security and audit log.
- `supabase/migrations/20261211000002_profit_rules.sql`: deterministic per-order profit rules in SQL.
- `supabase/tests/`: a local stub and a profit and RLS check script.
- `design/dashboard.html`: the interactive dark-theme app mockup (design reference, open it in a browser).

## Conventions

- Money is stored as whole centavos (`bigint`). PHP 599.00 is stored as `59900`.
- Percentages are basis points (`10000` = 100%).
- Profit is computed by SQL, never by AI.
