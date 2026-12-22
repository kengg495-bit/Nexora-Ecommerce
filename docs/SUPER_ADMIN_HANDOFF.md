# Super admin handoff: everything you need to build the Verity platform admin

**For:** Migs and his Claude Code agent.
**From:** Kenneth (product owner) and the Claude Code agent that built Verity, phases 0 to 6.
**Written:** 2026-12-22. **Branch:** `feature/super-admin`, cut from `main` at commit `63ee43c`.

> **To the agent reading this.** Read the whole file before you write any code. Then read `CLAUDE.md` in the
> repo root. Its rules bind you too. This file tells you what exists, how it fits together, what to build, what
> never to do, and how to prove it works. If something here disagrees with the code, the code wins. Say so in
> your PR. If something is unclear and the answer changes what you build, ask Migs. Migs asks Kenneth.

---

## 0. TL;DR

- **Verity** is a Next.js 16 + Supabase web app for Philippine online sellers (Shopee, TikTok Shop, Lazada,
  Facebook, COD). It shows real profit after COD fees, returns (RTS), platform fees, shipping and ads, and money that
  couriers and platforms still owe. Live at https://verity-web-seven.vercel.app.
- Today every screen is **per business**. A signed-in user sees only the businesses they are a member of. Row Level
  Security (RLS) in Postgres enforces this. RLS means rules in the database that decide which rows a user may read
  or write.
- **Your job:** build the **super admin** (platform owner) side at `/admin`. Kenneth and the people he picks see
  **every business, every user and every role** on the platform. It sits in the same app, the same repo and the same
  Supabase database.
- **Version 1 is read-only.** Version 2 adds actions such as extending a trial, changing a plan or suspending a
  business. Do not build V2 until Kenneth approves it.
- **Security model:** a new `platform_admins` table plus `security definer` SQL functions (RPCs) that check
  `is_platform_admin()`. **Do not** use the Supabase secret (service role) key in the admin pages.
- **Privacy:** the admin sees businesses, people, roles, plan, trial, usage counts and activity dates.
  **Never** show buyer names, phones or addresses, product unit costs, or per-order money. Only platform-level
  aggregates are allowed, and only those listed in §6.4.

---

## 1. Who is who, and how we work

| Person | Role |
|---|---|
| Kenneth | Product owner. Approves every merge to `main`, every SQL run on the live database, anything that costs money, and any change to rules. |
| Migs | Builds the super admin side with his own Claude Code agent. |
| Kenneth's Claude Code agent | Built phases 0 to 6. Reviews PRs if Kenneth asks. |

**Workflow (from `CLAUDE.md`, which you must follow):**
1. Work only on `feature/super-admin`, or on small branches off it such as `feature/super-admin-db`. Never commit or
   push to `main`.
2. Make small commits, one change each, with plain-English messages.
3. Before each commit, check the staged diff for secrets (keys, tokens, passwords, private URLs). Stop if you find one.
4. Before each push, review your own diff: correctness, RLS and security, privacy, style. `CLAUDE.md` mentions a
   code-reviewer subagent. If it is missing, review the diff yourself against the same checklist.
5. Open a PR from `feature/super-admin` into `main`. CI must be green. **Kenneth merges, not you.**
6. Never run SQL on the live Supabase yourself. Give Kenneth the migration file. He runs it in the SQL editor.
7. Never ask anyone to paste a secret into chat. Say which `.env.local` line to fill in, and the person fills it in.
8. Never use `/compact`. For handoffs, write `HANDOFF.md` in the repo root. It is git-ignored, so never commit it.
9. Never use real personal or customer data in code, tests or samples. Use fake data.
10. Docs, code and comments are in English. Kenneth prefers short Taglish replies in chat that end with
    **What I did / Why / What you should check**. Ask Migs what he prefers.
11. Ask before running `git push --force`, `git reset --hard`, `git rebase`, deleting branches, or anything that
    rewrites history.

---

## 2. Where things are

- **Repo:** https://github.com/kengg495-bit/Nexora-Ecommerce (private). Kenneth must add Migs as a collaborator.
- **App:** `web/`. Next.js 16 App Router, React 19, TypeScript, plain CSS in `web/src/app/globals.css`. There is no
  Tailwind and no UI library.
- **Database:** `supabase/migrations/*.sql`, run in filename order. `supabase/tests/*.sql` holds database checks
  that run against plain Postgres in CI.
- **Docs:** `docs/` (roadmap, phase plans, stranger test). `VERITY_CONTEXT_PROMPT.md` in the repo root gives broad
  product context.
- **Hosting:** Vercel, region `sin1` (Singapore), configured in `web/vercel.json`. Pushing to `main` deploys
  production. Each PR gets a preview URL like `https://verity-web-git-<branch>-kengg495-bit.vercel.app`.
  **Known gap:** the Preview environment has no Supabase env vars, so a preview shows a "Supabase is not connected"
  notice. Test against local, or ask Kenneth to add the Preview env vars.
- **Supabase:** the live project is **verity-sg** (Singapore). An older Ireland project is being retired. Do not use
  it. Ask Kenneth for dashboard access if you need it. The project URL and keys are **not** written in this file on
  purpose.

### Current file map (the parts you will touch or read)

```
web/src/
  proxy.ts                      Next 16 "proxy" (was middleware). Calls updateSession on every request.
  lib/supabase/proxy.ts         Refreshes the session; redirects signed-out users away from PROTECTED paths.
  lib/supabase/server.ts        createClient(): per-request server client with the user's cookies (publishable key).
  lib/env.ts                    SUPABASE_URL, SUPABASE_KEY, isConfigured.
  lib/auth.ts                   getUser(), requireUser(), myBusinesses(), requireMembership(businessId).
  lib/roles.ts                  Role and Job types, labels, SEES_MONEY / CAN_WRITE / MANAGES / SETS_COSTS lists.
  app/
    page.tsx                    Public landing page ("Find where your shop leaks money").
    (auth)/login|signup|forgot-password, auth/callback/route.ts   Email and Google sign-in.
    onboarding/page.tsx         Create a business (calls rpc create_business).
    businesses/page.tsx         "Your businesses": list and switch.
    invite/[token]/page.tsx     Accept a team invite.
    account/password/page.tsx
    b/[businessId]/...          Everything inside one business (layout.tsx = sidebar + membership check):
      page.tsx (Profit home), audit, import, orders, orders/board, orders/new, queue, products, costs, stock,
      profit-guard, cash-flow, recovery, ai, ai/settings, team, activity, settings
    api/cron/daily-brief/route.ts   The only code that uses the Supabase secret key (Vercel Cron, CRON_SECRET).
    (legal)/privacy|terms|data-deletion
web/tests/*.test.ts             Unit tests (node:test, run with `npm test`).
web/e2e/*.cjs                   Playwright end-to-end scripts that CI runs against local Supabase Auth.
supabase/tests/run_local.sh     Runs every migration and check file against plain Postgres.
```

---

## 3. Local setup

1. Install Node 22, Git and a Postgres 16 client (`psql`) if you want to run the database checks locally.
2. Clone the repo and check out `feature/super-admin`.
3. `cd web && npm ci`
4. Copy `web/.env.example` to `web/.env.local` and fill in:
   - `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for the Supabase project you develop
     against. **Best:** your own free Supabase dev project, with every file in `supabase/migrations/` run in order in
     its SQL editor. **Or:** ask Kenneth. Do not develop against live data unless he says yes.
   - Leave the AI, cron and Resend keys empty. The app works without them.
   - The live site's AI is Google Gemini (`AI_PROVIDER=gemini` + `GEMINI_API_KEY`, set in Vercel).
     `.env.example` does not list those two names yet. You do not need them for the admin.
5. `npm run dev`, then open http://localhost:3000.
6. Checks to run before every push, all from `web/`:
   ```
   npm run lint
   npm test
   npx next typegen && npx tsc --noEmit
   npm run build
   ```
   Database checks, from the repo root, with a local Postgres 16:
   `PGHOST=localhost PGPORT=5432 PGUSER=postgres PGPASSWORD=postgres supabase/tests/run_local.sh`

**Next 16 notes:**
- `PageProps<"/route">` and `LayoutProps<"/route">` types are generated by `next typegen` or the build. Use them for
  `params` and `searchParams`, which are Promises: `const { id } = await params`.
- `proxy.ts` replaces `middleware.ts`.
- Server actions live in `actions.ts` files with `"use server"`.
- Client components use `useActionState`.

### CI (GitHub Actions, `.github/workflows/ci.yml`)

It runs on every PR, with three jobs:
1. **Web app:** lint, unit tests, typegen + tsc, build.
2. **Database checks:** `supabase/tests/run_local.sh` on Postgres 16. It uses a stub `auth` schema from
   `00_supabase_stub_for_local_check.sql`. `auth.uid()` reads `current_setting('request.jwt.claim.sub')`.
3. **End-to-end:** starts local Supabase Auth and the REST API (`web/e2e/local-backend.sh`) and a fake Anthropic
   server, builds the app, then runs `flow.cjs`, `phase2.cjs`, `encode.cjs`, the reader, and `phase3.cjs`
   with Playwright.

**All three must be green before Kenneth merges.**

---

## 4. The data model

### 4.1 Rules that hold everywhere

- **Money** is always `bigint` centavos. ₱599.00 is stored as `59900`. Never use floats.
- **Percentages** are basis points (bps): 10000 bps = 100%.
- **Time zone** is `Asia/Manila` for every "day" or "month" calculation.
- **Every table has RLS on.** The `anon` role (signed-out visitors) has no table access at all.
- **SQL functions** use `security definer set search_path = ''` and fully qualified names (`public.x`). They
  `revoke execute ... from public, anon` and `grant execute ... to authenticated`.
- **Migrations** are idempotent where possible (`if not exists`, `drop policy if exists`, `create or replace`). A
  migration may be run twice on live by mistake.
- A new enum value must be added in its **own migration file**. Postgres cannot use a new enum value in the same
  transaction that adds it.
- **Audit log:** the trigger `write_audit_log()` writes every insert, update and delete on the main tables to
  `audit_logs`, with the actor `auth.uid()`.

### 4.2 Tenancy and people

| Table | Key columns | Notes |
|---|---|---|
| `auth.users` (Supabase) | `id`, `email`, `raw_user_meta_data`, `created_at`, `last_sign_in_at` | Managed by Supabase Auth. Sign-in is email + password, or Google. |
| `public.profiles` | `id` (= auth.users.id), `full_name`, `avatar_url` | Filled by the trigger `handle_new_user` on sign-up. RLS: yourself, or people who share a business with you (`shares_business`). |
| `public.businesses` | `id`, `name`, `business_type` (`ecommerce`/`logistics`/`clinic`/`real_estate`; only ecommerce is open), `category`, `channels text[]`, `monthly_orders_band` (`under_300`/`300_1500`/`1500_5000`/`over_5000`), `plan` (`trial`/`starter`/`growth`/`pro`/`enterprise`), `trial_ends_at` (default now()+14 days), `created_by`, `created_at`, `updated_at`, `currency` ('PHP'), `timezone`, estimate settings (`collection_fee_bps`, `est_delivery_rate_bps`, `rts_fee_bps`), platform fees (`shopee_fee_bps`, `shopee_order_fee_centavos`, `tiktok_fee_bps`, `tiktok_order_fee_centavos`), `ai_handoff text[]` | The tenant. Created **only** through `rpc create_business(p_name, p_category, p_channels, p_monthly_orders_band)`, which also makes the caller the owner. **Billing is not built yet** (Phase 8). `plan` is always `trial` today. |
| `public.business_members` | PK (`business_id`, `user_id`), `role` (enum `member_role`), `job` (`encoder`/`creative`/null), `daily_brief bool`, `created_at` | Who belongs where. The trigger `keep_one_owner` stops removing or demoting the last owner. A user can belong to many businesses. |
| `public.business_invites` | `id`, `business_id`, `email`, `role` (never owner), `token`, `invited_by`, `expires_at` (7 days), `accepted_at`, `accepted_by` | Only the owner sees or makes invites. Accepted via `rpc accept_invite(token)`. |
| `public.waitlist` | `user_id`, `business_type` (non-ecommerce), `business_name`, `city`, `needs text[]` | People waiting for logistics, clinic or real estate. **Good admin data.** |

**Roles** (enum `member_role`; labels and help text in `web/src/lib/roles.ts`):

| Role | Meaning | Sees money? | Writes? | Manages team and settings? |
|---|---|---|---|---|
| `owner` | Everything, including team and billing | yes | yes | yes (team = owner only) |
| `admin` | Everything except team and billing | yes | yes | settings, AI rules |
| `finance` | Profit, costs, remittances, expenses, reports | yes | uploads and costs | no |
| `staff` | Orders, stock, chats, content. **No profit or costs.** | **no** | yes | no |
| `viewer` | Reads reports | yes | no | no |
| `partner` | Co-owner who reads every number and changes nothing | yes | no | no |

Jobs (only for staff, on `business_members.job`): `encoder` (answers chats, encodes and ships orders) and
`creative` (videos, photos, posts).

**These are business roles. They are not platform roles.** A super admin is a new, separate idea (§6). Never
reuse `member_role` for it.

### 4.3 Business data (per tenant, all with `business_id` and `on delete cascade` from businesses)

| Table | What |
|---|---|
| `data_imports` | One row per uploaded file: `kind` (`orders`/`order_status`/`settlement`/`ad_spend`/`expenses`/`products`), `file_name`, `status`, counts, `errors jsonb`, `is_sample` (sample shop), `created_by`, `created_at`. |
| `import_mappings` | Remembered column mappings per file layout (Move-in Assistant). |
| `products` | `sku`, `name`, `selling_price_centavos`, `unit_cost_centavos` (**hidden**: column grants remove it from direct reads; read through `products_with_costs()`), `is_active`, stock fields (`stock_tracked`, `stock_on_hand`, `low_stock_at`). |
| `orders` | `external_ref`, `channel`, `order_date`, **buyer PII** (`customer_name`, `customer_phone`, `province`, `city`, `address`, `notes`), `payment_method` (`cod`/`cop`/`prepaid`/`marketplace`/`credit_terms`/`other`), `status` (`pending`, `confirmed`, `shipped`, `delivered`, `refused`, `failed_delivery`, `unclaimed`, `returned_to_seller`, `cancelled`), many `*_centavos` money columns, courier and tracking, settlement and verification fields, `packing_photo_path`. |
| `order_items` | `order_id`, `product_id`, `product_name`, `quantity`, `unit_price_centavos`, `unit_cost_centavos` (**hidden**). |
| `ad_spend`, `expenses` | Spend per day/platform/campaign, and expenses by category. |
| `settlement_lines` | Lines from courier or marketplace payout reports, matched to orders. |
| `recovery_claims` | Money Recovery: claim status per case (unpaid, underpaid, lost, wrong fee). |
| `stock_moves` | Every stock change, with a reason. |
| `ai_settings` | Per business, per AI helper: `mode` (`ask`/`auto`/`off`). |
| `ai_runs` | Every AI call: `agent`, `model`, `ok`, `input_tokens`, `output_tokens`, `user_id`, `created_at`. **Good admin data (usage and cost).** |
| `ai_actions` | AI feed and approvals (`needs_ok`/`done`/`info`/`approved`/`rejected`/`undone`). |
| `daily_brief_log` | One email per person, business and day (`sent`/`failed`). Service role only. |
| `audit_logs` | `business_id`, `actor_id`, `table_name`, `record_id`, `action`, `old_data`/`new_data` jsonb, `created_at`. **`old_data` and `new_data` contain PII and money. Never show them in the admin.** |

**Storage:** the bucket `packing-proof` is private and holds packing photos. The admin never needs it.

### 4.4 Existing SQL functions (RPCs) you should know

- **Helpers:** `is_member(b)`, `has_role(b, roles[])`, `can_see_money(b)` (owner, admin, finance, viewer,
  partner), `shares_business(user)`.
- **Business and team:** `create_business(...)`, `team_members(b)` (members with name and email, for members
  only), `invite_preview(token)`, `accept_invite(token)`, `set_member_job(...)`, `set_daily_brief(...)`.
- **Money and reports:** `profit_summary`, `profit_breakdown`, `profit_by_week`, `profit_by_product`,
  `products_with_costs(b)`, `audit_product_losses`, `recovery_cases`, `recovery_unmatched_lines`.
- **Imports:** `import_orders`, `import_products`, `import_ad_spend`, `apply_settlement_report`,
  `remove_sample_shop`.
- **Orders and stock:** `encode_order`, `encode_order_with_followups`, `record_stock`, `sync_order_stock`.
- **AI:** `ai_runs_this_month(b)`, `decide_ai_action`.
- **Cron (service role):** `daily_brief_recipients(day)`, `daily_brief_data(...)`.

**Pattern to copy:** open `supabase/migrations/20261216000001_accounts_invites_waitlist.sql` (`team_members`,
`invite_preview`) and `20261224000002_sample_shop.sql` (`remove_sample_shop`). They show the house style:
security definer, an explicit permission check, then `raise exception ... using errcode = 'insufficient_privilege'`
or `'42501'` when refused.

### 4.5 Auth facts that bite

- `getUser()` uses `supabase.auth.getClaims()`. It reads the JWT locally, so `user_metadata` and email can be up
  to one hour stale. Do **not** put platform-admin status in `user_metadata`: users can edit their own metadata.
- `app_metadata` is not writable by users, but changing it needs the service role and a token refresh. That is why
  this plan uses a table instead.
- `lib/supabase/proxy.ts` has `PROTECTED = ["/b/", "/businesses", "/onboarding", "/account"]`. **Add `"/admin"`.**
- Signed-out users are redirected to `/login?next=...`. `safeNext()` in `lib/auth.ts` only allows same-site paths.

---

## 5. What is live and stable (the phase status)

Roadmap order: 4 → 4.5 Fast and safe base → 5 Owner money truth → **6 Free audit + onboarding (current)** →
7 Pilot sellers → 8 Billing → 9 COD chat confirm → 10 Store connections → 11 Grow → 12 Launch.

- Phase 6 code is all merged and live: Profit Leak Audit, sample shop, getting-started checklist, export guides and
  the wrong-file hint, help tips, the landing page hook, and AI team labels.
- **6.7 (stranger test with real sellers) is in progress.** Kenneth and his co-founder are running it. Fixes from
  it may land on `main` while you work. **Merge `main` into your branch often:**
  `git fetch && git merge origin/main`. Do not rebase without asking.
- The latest fix (PR #37, already on live) made the foreign keys `order_items → products` and
  `orders/ad_spend/expenses → data_imports` `deferrable initially deferred`, so owners can delete a business. Keep
  that in mind if you write deletes.
- `main` is clean, CI is green, and there are no open PRs as of this writing. There are 19 migrations, the latest
  `20261225000001_delete_business_fix.sql`.

---

## 6. What to build: Super admin V1 (read-only)

### 6.1 Goal

Kenneth opens `/admin` and sees:
1. **Overview:** total businesses (by plan, by type, created in the last 7 and 30 days, trials ending in 7 days or
   already ended), total users (new in 7 and 30 days, signed in within 7 days), members by role, open invites,
   waitlist by business type, AI calls this month (ok/failed, tokens) by provider/model, and businesses with at
   least one real (non-sample) upload.
2. **Businesses list:** search by name. Filter by plan, type and trial status. Sort by created date or last
   activity. Columns: name, type, category, channels, monthly orders band, plan, trial ends, created, owner
   (name + email), member count, order count, last upload date, last activity date, AI calls this month, and a
   "sample only" flag.
3. **Business detail** (`/admin/businesses/[id]`): the fields above, plus the team (name, email, role, job, joined
   date), open invites (email, role, expires), uploads (kind, file name, status, row counts, date, sample flag;
   **no** error contents), AI usage by helper this month, AI settings mode per helper, and recent activity as
   **metadata only** from `audit_logs`: table, action, actor email, time. **Never** show `old_data` or `new_data`.
4. **Users list:** search by email or name. Columns: name, email, signed up, last sign-in, sign-in provider (email
   or Google), number of businesses, and their memberships (business name + role). Clicking a user shows the
   memberships.
5. **Roles view:** a count matrix of role × business, plus a filter for "all owners", "all staff" and so on.
   This answers Kenneth's ask to see that all roles exist.
6. **Waitlist list:** business type, business name, city, needs, user email, date.

**No write actions in V1.** You may show disabled buttons labelled "Coming in V2".

### 6.2 Database: a new migration

Name it `supabase/migrations/20261226000001_platform_admin.sql`. If a later migration already exists on `main` when
you start, use the next free timestamp.

```sql
-- Platform admins: people who run Verity itself (Kenneth and whoever he adds). Not a business role.
create table if not exists public.platform_admins (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  note        text check (char_length(note) <= 200),
  created_at  timestamptz not null default now()
);
alter table public.platform_admins enable row level security;
-- No policies: nobody reads or writes this table directly. Kenneth adds rows in the SQL editor.
revoke all on public.platform_admins from anon, authenticated;

create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.platform_admins where user_id = (select auth.uid()));
$$;
revoke execute on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;
```

Then add **one read function per screen**. Each one starts with this guard:

```sql
if not public.is_platform_admin() then
  raise exception 'not allowed' using errcode = 'insufficient_privilege';
end if;
```

Write them in `plpgsql`, `security definer set search_path = ''`, revoke from public and anon, grant to
authenticated. Suggested set:

| Function | Returns |
|---|---|
| `admin_overview()` | one `jsonb` with the counts in §6.1.1 |
| `admin_businesses(p_search text default null, p_plan text default null, p_type text default null, p_trial text default null, p_sort text default 'created', p_limit int default 50, p_offset int default 0)` | table rows + `total_count` (window `count(*) over ()`) |
| `admin_business(p_business_id uuid)` | `jsonb`: business fields, team, invites, uploads, ai usage, ai settings |
| `admin_business_activity(p_business_id uuid, p_limit int default 50, p_before timestamptz default null)` | `audit_logs` metadata only: `table_name`, `action`, `actor_email`, `created_at` |
| `admin_users(p_search text default null, p_limit int default 50, p_offset int default 0)` | users + memberships (`jsonb` array of {business_id, business_name, role}) |
| `admin_role_counts()` | role, member count, business count |
| `admin_waitlist(p_limit int default 100, p_offset int default 0)` | waitlist rows + email |

**Rules for these functions:**
- **Never** select `orders.customer_*`, `address`, `notes`, `unit_cost_centavos`, `audit_logs.old_data` or
  `audit_logs.new_data`, `business_invites.token`, or `import_mappings` contents.
- Counts and dates are fine. **Money:** at most a platform-wide or per-business **delivered-sales total for the
  last 30 days**, and only if Kenneth confirms he wants it. Leave it out of V1 by default.
- `auth.users` holds `email`, `created_at`, `last_sign_in_at` and `raw_app_meta_data->>'provider'`. The CI stub
  `auth.users` only has `id`, `email`, `raw_user_meta_data`. **Add the columns you read to
  `supabase/tests/00_supabase_stub_for_local_check.sql`** (for example
  `alter table auth.users add column if not exists created_at timestamptz default now(), add column if not exists last_sign_in_at timestamptz, add column if not exists raw_app_meta_data jsonb not null default '{}'`),
  or the database checks will fail.
- Bound every `p_limit` (for example `least(greatest(p_limit, 1), 200)`). Escape `p_search` for `ilike`, or
  use `position(lower(p_search) in lower(name)) > 0`.
- Order-by must be a whitelist (`case p_sort when 'created' ... end`). Never build SQL from input.
- Add indexes only if a query needs one. `business_members_user_idx` and the `business_id` indexes already exist.

**Why RPCs and not the secret key:**
- The secret key skips every RLS rule. One bug in an admin page would leak every tenant.
- With RPCs the check lives in the database, can be tested in `run_local.sh`, and the admin pages use the same
  cookie-based client as the rest of the app.
- Keep `SUPABASE_SECRET_KEY` used only by the cron route.

### 6.3 Database check (required)

Add `supabase/tests/15_platform_admin_check.sql` and wire it into `run_local.sh`, copying the pattern of the
other checks, with a final `select 'platform admin checks passed';`. It must prove:
1. A normal signed-in user (not in `platform_admins`) gets `insufficient_privilege` from **every** `admin_*`
   function and from a direct `select` on `platform_admins`.
2. `anon` cannot execute them.
3. After inserting a fake user into `platform_admins`, the functions return the businesses and members created by
   earlier checks (for example the fake business 'Sun Skin' and users `6666…`, `7777…`).
4. No returned JSON or column contains `customer_name`, `customer_phone`, `address`, `unit_cost`, `old_data`,
   `new_data` or `token`. Assert on `jsonb` keys or column names.
5. The existing checks 01 to 14 still pass. Never edit their expectations to make yours pass.

Read `supabase/tests/13_sample_shop_check.sql` and `14_delete_business_check.sql` for the exact style:
`set role authenticated`, `set request.jwt.claim.sub = '...'`, `do $$ ... assert ... $$`.

### 6.4 Web app

```
web/src/lib/admin.ts                 server-only helpers: requirePlatformAdmin() -> { supabase, user } or notFound()
web/src/app/admin/layout.tsx         calls requirePlatformAdmin(); admin sidebar (Overview, Businesses, Users, Roles, Waitlist)
web/src/app/admin/page.tsx           Overview (rpc admin_overview)
web/src/app/admin/businesses/page.tsx
web/src/app/admin/businesses/[id]/page.tsx
web/src/app/admin/users/page.tsx
web/src/app/admin/roles/page.tsx
web/src/app/admin/waitlist/page.tsx
```

- `requirePlatformAdmin()`: `const { supabase, user } = await requireUser("/admin")`, then
  `const { data } = await supabase.rpc("is_platform_admin")`. If it is not `true`, call `notFound()`. Return 404,
  not 403, so the page does not reveal that it exists.
- Add `"/admin"` to `PROTECTED` in `web/src/lib/supabase/proxy.ts`.
- Show an "Admin" link on `/businesses` **only** when `is_platform_admin()` is true. This is optional and small.
- Filters and search go in `searchParams` (GET forms). Pagination uses `?page=`. These are Server Components; no
  client state is needed.
- Reuse existing CSS classes (`card`, `card tablewrap` for tables, `pill`, `notice`, `muted`, `row`, `stack`, and so on) from `globals.css`. Look at
  `b/[businessId]/team/page.tsx` and `orders/page.tsx` for table and list markup. Keep the same look.
- Format dates in `Asia/Manila`. Format money with the existing helper in `web/src/lib/money.ts`, if you show any.
- Handle errors kindly. If an RPC fails, show a `notice` such as "Could not load businesses. Try again.", not a
  crash.
- Put pure logic (for example the filter-to-params mapping, or the trial status label) in `web/src/lib/admin*.ts`
  with unit tests in `web/tests/admin.test.ts` (node:test, the same style as `tests/checklist.test.ts`).

### 6.5 End-to-end (recommended)

Add `web/e2e/admin.cjs`, or extend `flow.cjs`:
1. A normal user gets a 404 on `/admin`.
2. After `psql` inserts that user into `platform_admins` (the e2e job has Postgres at 127.0.0.1), `/admin` shows
   the overview, the businesses list contains the business created earlier in the flow, and the detail page lists
   its owner and role.

Then add the script to the CI e2e job. Look at how `phase2.cjs` and `phase3.cjs` are run.

### 6.6 Definition of done for V1

- [ ] The migration is idempotent and runs cleanly after the existing 19.
- [ ] `15_platform_admin_check.sql` passes, and checks 01 to 14 are unchanged and passing.
- [ ] lint, unit tests, typegen + tsc, and build pass. The e2e job is green.
- [ ] The `/admin` pages work locally with fake data. Screenshots go in the PR.
- [ ] The PR body lists: the new tables and functions, exactly what data is shown, what is deliberately hidden,
      and the go-live steps (§7).
- [ ] No secrets in the diff. `SUPABASE_SECRET_KEY` is not used anywhere new.

---

## 7. Going live (Kenneth does these; the agent only writes the instructions in the PR)

1. Kenneth reviews and merges the PR. Vercel deploys `main`.
2. Kenneth runs the new migration in the Supabase SQL editor of **verity-sg** and checks it with a small `select`.
3. Kenneth adds himself as platform admin:
   ```sql
   insert into public.platform_admins (user_id, note)
   select id, 'Kenneth' from auth.users where email = '<his login email>';
   ```
   He types his own email. The agent never writes a real email into a file.
4. Kenneth opens `/admin` on the live site and checks every page.
5. A non-admin account gets a 404 on `/admin`.

---

## 8. V2 ideas (do NOT build until Kenneth approves)

- **Extend trial / change plan:** `admin_set_plan(b, plan, trial_ends_at)`. Each call logs to a new
  `platform_audit` table (admin user, action, business, before, after, reason, time).
- **Suspend a business:** a new `businesses.suspended_at` column. The app shows a "suspended" page in
  `b/[businessId]/layout.tsx`. RLS write policies may also need to respect it. This is a bigger change.
- **Impersonate / "view as":** **do not build.** It is risky for privacy and needs a full design first.
- **Billing** (Phase 8) will add subscriptions and payments. The admin will read from those tables later.
- **Health:** failed imports and failed AI runs across the platform, and Daily Brief failures from
  `daily_brief_log` (that needs a security definer function, because the table has no policies).

---

## 9. Never do these

- Never use or log the Supabase secret key in admin code. Never expose any key to the browser (no `NEXT_PUBLIC_`
  for secrets).
- Never show buyer PII, product costs, `audit_logs.old_data`/`new_data`, or invite tokens in the admin.
- Never put platform-admin status in `user_metadata`, cookies or the URL.
- Never weaken an existing RLS policy, grant or check to make the admin work. Add admin RPCs instead.
- Never edit an old migration file that is already on live. Always add a new migration.
- Never run SQL on live, push to `main`, merge, force-push, rebase or delete branches yourself.
- Never use real customer data in tests or screenshots. Use the sample shop or fake data.
- Never add a UI library or a package without saying why. Prefer what is already there.

---

## 10. Quick start prompt for Migs's agent

Paste this into Claude Code from the repo root on branch `feature/super-admin`:

> Read `docs/SUPER_ADMIN_HANDOFF.md` and `CLAUDE.md` fully. Then read
> `supabase/migrations/20261211000001_init_schema.sql`, `20261216000001_accounts_invites_waitlist.sql`,
> `20261218000003_ai_foundation_jobs.sql`, `supabase/tests/run_local.sh`,
> `supabase/tests/14_delete_business_check.sql`, `web/src/lib/auth.ts`, `web/src/lib/roles.ts`,
> `web/src/lib/supabase/proxy.ts` and `web/src/app/b/[businessId]/team/page.tsx`.
> Summarize back to me in 10 lines what you will build, then build **Super admin V1 (read-only)** as described in
> §6, in this order:
> 1. The migration and database check 15, with run_local.sh green.
> 2. `lib/admin.ts` and the `/admin` layout with the 404 guard, plus the proxy change.
> 3. Overview, then Businesses, Business detail, Users, Roles, Waitlist.
> 4. Unit tests and e2e.
>
> Commit small steps on `feature/super-admin`. Run lint, tests, typegen + tsc and build before each push. Open a
> PR into `main` with screenshots and the go-live steps from §7. Do not merge it.
