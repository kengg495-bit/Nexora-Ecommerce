# Verity Ecommerce

COD-aware profit intelligence for Philippine online sellers. Verity tracks what an order really earns after cash on delivery fees, returns to sender (RTS), courier remittances and marketplace payouts.

The product was called **Nexora** until December 2026. The market research in `reports/` and `research_notes/` keeps the old name as written at the time. The GitHub repository can be renamed in its settings; GitHub redirects the old address.

## Status

Phases 0–2 are built (see `docs/BUILD_PLAN.md`): accounts, Google sign-in, business setup, team roles,
invites, activity log, waitlist, CSV and Excel uploads, and the profit dashboard (Verified vs Estimated). They are tested locally and in CI, but **not yet deployed**: there is no Supabase
deployment yet (Kenneth's Supabase dev database is set up; hosting will be Vercel). See `web/README.md` for how to put it online.

## What's here

- `web/`: the Next.js app. Start with `web/README.md`.
- `supabase/migrations/20261216000001_accounts_invites_waitlist.sql`: profiles, business setup, invites, waitlist, owner rules.
- `supabase/config.toml`: Supabase CLI settings (Google sign-in reads its keys from environment variables).
- `.github/workflows/ci.yml`: lint, types, build, database checks and the end-to-end flow.
- `docs/BUILD_PLAN.md`: the step-by-step plan for the full product.
- `supabase/migrations/20261211000001_init_schema.sql`: multi-tenant tables, row level security and audit log.
- `supabase/migrations/20261211000002_profit_rules.sql`: deterministic per-order profit rules in SQL.
- `supabase/tests/`: a local stub and a profit and RLS check script.
- `design/dashboard.html`: the interactive dark-theme app mockup (design reference, open it in a browser).

## Conventions

- Money is stored as whole centavos (`bigint`). PHP 599.00 is stored as `59900`.
- Percentages are basis points (`10000` = 100%).
- Profit is computed by SQL, never by AI.
