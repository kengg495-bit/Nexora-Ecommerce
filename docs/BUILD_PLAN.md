# Verity build plan: from mockup to a working website

Written 2026-12-16. This plan turns the mockups in `design/` into a real product that sellers can sign up for and use. It covers the order of work, sign-in with Google, store and ad connections (Meta, TikTok, Shopee, Lazada, couriers), and the open-source AI pieces to reuse.

Platform rules change often. Every approval step, fee and limit below must be checked on the official developer page at the time we apply.

---

## 1. Two kinds of "login" (important)

| | What it is | Example | Who uses it |
|---|---|---|---|
| **Sign in to Verity** | The seller creates a Verity account and logs in | "Continue with Google", or email and password | Every user |
| **Connect a store or ad account** | After logging in, the seller lets Verity read their store data | "Connect Shopee", "Connect TikTok Shop", "Connect Meta Ads" | Owners and admins only |

- Google (and later Facebook) is only for **signing in**.
- Shopee, TikTok Shop, Lazada and Meta Ads are **connections**. Each one asks the seller to log in to that platform and press "Allow". Verity then gets a token to read orders, payouts or ad spend.
- A seller can sign in with Google and still connect Shopee, TikTok and Meta. The two do not depend on each other.

---

## 2. Tech stack (already decided)

| Part | Tool | Why |
|---|---|---|
| Website and app | **Next.js + TypeScript** on **Vercel** | One codebase for pages and server code; made by the Next.js team, so no adapter is needed (final choice 2026-12-17). The free Hobby plan is for non-commercial use only: move to Pro before charging sellers |
| Database, login, files | **Supabase** (Postgres, Auth, Storage, row-level security) | Built-in Google sign-in; each business only sees its own rows |
| Background jobs | Supabase Edge Functions or a small worker with a queue | Syncing stores every few minutes, nightly checks |
| AI | Claude or OpenAI API through the **Vercel AI SDK** | Chat, summaries and suggestions; profit math stays in SQL |
| Payments for Verity plans | **PayMongo** or **Xendit** | GCash, Maya and cards in the Philippines |
| Email and SMS | Resend (email); Semaphore or similar (SMS) | Login links, daily brief, alerts |

Money is stored as whole centavos and percentages as basis points, as in `supabase/migrations/`.

---

## 3. Start these applications now (they take weeks)

Platform approvals are the slowest part. Apply in week 1, while the code is being written.

| # | What | Why we need it | Notes |
|---|---|---|---|
| 1 | Business registration (DTI or SEC), BIR, business bank account | Every platform asks for a verified business | Needed before most items below |
| 2 | Domain (e.g. verity.ph) and business email | Login pages, privacy policy URL, app reviews | Platforms reject apps without a real website and policy pages |
| 3 | Privacy policy, terms, data deletion page | Required by Google, Meta, TikTok and the Data Privacy Act | Draft with a lawyer; register with the NPC if required |
| 4 | **Google Cloud project + OAuth consent screen** | "Continue with Google" | Basic scopes (email, name, photo) are simple; logo display needs brand verification |
| 5 | **Meta Business verification + Meta developer app** | Meta Ads spend, Facebook Page and Instagram messages | Managing other businesses' ad accounts needs **Advanced Access** to `ads_read`, which needs App Review and business verification. Meta also asks for real API usage before Advanced Access, so we start with Standard Access and our own test ad account. |
| 6 | **TikTok Shop Partner Center** (Southeast Asia), as an app developer (ISV) | TikTok Shop orders, products, payouts | The region is chosen at sign-up and reportedly cannot be changed. Approval time varies by report. |
| 7 | **TikTok for Business developer app** (Marketing API) | TikTok ad spend | Separate from TikTok Shop |
| 8 | **Shopee Open Platform** partner account (Philippines) | Shopee orders, products, payouts | Rules differ per country; follow the Philippines developer guide. We get a Partner ID and Partner Key after approval. |
| 9 | **Lazada Open Platform** app | Lazada orders and payouts | Can come after Shopee and TikTok |
| 10 | Courier accounts: J&T, Flash, Ninja Van, LBC | Delivery status and COD remittance | Many couriers only give API access to partners or large shippers. **CSV upload is the fallback.** |
| 11 | PayMongo or Xendit merchant account | Charging Verity subscriptions | Needs the business registration from item 1 |

Until an approval comes through, that channel works through **CSV import**. This is why CSV import is built first.

---

## 4. Step-by-step build order

Each phase ends with something a real seller can use.

### Phase 0: Setup (week 1)
1. Create the Next.js project in this repository, connect Vercel and Supabase (separate dev and production projects).
2. Add CI on GitHub: type check, lint, database tests in `supabase/tests/`.
3. Error tracking (Sentry) and product analytics (PostHog).
4. Start every application in section 3.

**Done when:** an empty site deploys automatically on every push.

### Phase 1: Accounts and security (weeks 2–3)
1. Supabase Auth with **Continue with Google** plus email and password (with email confirmation).
2. Sign-up flow from `design/login.html`: name, business type, business name, channels, order volume, suggested plan.
3. Businesses, members and roles (owner, admin, staff, viewer, partner) with row-level security, so a user only sees businesses they belong to.
4. Invite a staff member or partner by email; they sign in with Google or a password.
5. Audit log for every change (who, what, before, after).
6. Waitlist for logistics, clinic and real estate.

**Done when:** a seller can sign up with Google, create a business, invite staff, and staff cannot see profit pages.

> **Progress (2026-12-16):** Phase 1 code is built in `web/` and the migration
> `20261216000001_accounts_invites_waitlist.sql`. Checked by CI: lint, types, build, database rules, and a browser
> test of the whole flow against real Supabase Auth. Not done yet: a live Vercel deployment, a real Google
> OAuth client, invite emails (owners copy the link for now), Sentry and PostHog (Phase 0, item 3), and the
> "suggested plan" step. Profit pages come in Phase 2; staff are already blocked from the activity log and settings.

### Phase 2: Profit engine with CSV import (weeks 4–7) — the core value
1. Upload CSV files from Shopee, TikTok Shop, Lazada, J&T and Flash. Map columns once per file type and remember them (the "Move-in Assistant" from the mockup, first without AI).
2. Products with costs; expenses; packaging.
3. Profit per order, per product and per week, computed in SQL. Each number marked **Verified** (from a payout or remittance) or **Estimated**.
4. Home page: "Today in 10 seconds", profit breakdown, COD money still with couriers.
5. Money recovery v1: orders delivered but not remitted, fee mismatches, returns not received.

**Done when:** 3 to 5 pilot sellers upload last month's files and agree the profit number matches their own count.

> **Progress (2026-12-17):** Items 1–4 are built, with migration `20261217000001_imports_costs_reports.sql`.
> - Upload `.csv` or `.xlsx` for orders, courier or payout reports, products with costs, and ad spend. Verity
>   guesses the columns, the seller fixes any it got wrong, and the matching is remembered per file layout.
>   Status words ("Returned", "Completed"…) are matched to Verity statuses. Uploading the same file again updates
>   orders instead of doubling them.
> - A courier or payout report marks orders **Verified**; everything else stays **Estimated** using the shop's
>   rules (COD fee, delivery rate, RTS fee) in Settings. New shops start at 2% COD fee and 85% delivered.
> - Profit per order, product and week is computed in SQL. Product costs and profit are hidden from staff by the
>   database itself (column grants and owner-rights views), not just by the pages.
> - Home: "Today in 10 seconds" sentence, estimated vs verified profit, money still owed by couriers, return rate,
>   "where the money went" breakdown, weekly profit chart, best and losing products.
> - Checked by `supabase/tests/03_imports_reports_check.sql` (hand-computed numbers) and the browser test
>   `web/e2e/phase2.cjs`, which uploads the sample files in `web/public/samples/`.
>
> Item 5 is only started: the home page shows money couriers still owe and flags credit-terms buyers past due. Fee-mismatch and
> "return not received" checks are next. Not done yet: built-in presets for each marketplace's exact export
> columns (needs real export files from pilot sellers) and very large files (one upload is limited to about 4 MB of data, roughly 15,000 order lines; bigger files must be split).

### Phase 3: Daily operations (weeks 8–10)
1. Orders board for staff (confirm, pack, ship, returns), with packing proof photo or video upload. Staff use phones, so the staff app must work well on mobile (installable web app); videos need storage limits and auto-delete after a set time.
2. Stock that goes down when packed and up when a good return comes back; blind stock counts.
3. Price helper and sale-day planner (pure math, no API needed).

**Done when:** pilot sellers' staff use Verity daily instead of a spreadsheet.

### Phase 4: Billing (weeks 10–11)
1. 14-day trial, then Starter ₱1,499, Growth ₱3,999, Pro ₱7,999 through PayMongo or Xendit (GCash, Maya, cards).
2. Plan limits (orders, users, channels), invoices, failed-payment reminders.

**Done when:** a pilot seller pays with GCash and gets an official receipt.

### Phase 5: Direct connections (weeks 11–16, depends on approvals)
Order of work: **Shopee → TikTok Shop → Meta Ads → TikTok Ads → Lazada → couriers.**
For each one:
1. "Connect" button that opens the platform's authorization page (OAuth).
2. Save the tokens encrypted; refresh them before they expire.
3. First import of the last 90 days, then sync every few minutes (or by webhook where offered).
4. Sync health screen: last sync time and errors per store.
5. Keep CSV import as the backup.

**Done when:** a seller connects a store once and new orders appear by themselves.

### Phase 6: AI helpers (from week 12, step by step)
Start with the helpers that only **read and suggest**, then add ones that **act after the owner approves**.

| Order | Helper | What it uses |
|---|---|---|
| 1 | Daily brief ("kita kahapon") by email first; Messenger or Viber later | Profit data + AI to write the summary. Meta limits messages sent more than 24 hours after the person last wrote, so a daily Messenger brief needs an approved message type; check before promising it. |
| 2 | Customer chat AI with handoff to staff | Chatwoot + our AI service, Messenger and Instagram first |
| 3 | Ads Analyst: pause losing ads (owner approves) | Meta and TikTok ad spend + profit per order |
| 4 | Restock forecast | statsforecast or Chronos-2 |
| 5 | Money Recovery Agent: drafts claim messages | Claims data + AI to write the message |
| 6 | Move-in Assistant with AI column matching | Uploaded files + AI |
| 7 | Trend Radar | Needs a trusted data source; research before building |

Rules for all AI: it only uses the seller's real data, every action that changes money or ads needs the owner's OK, and every AI action is in the audit log with Undo where possible.

### Phase 7: Launch (after the pilot)
Security review, load test, backups and restore test, support process, then open sign-ups.

---

## 5. Open-source pieces to reuse

From `research_notes/.../open_source_ai.md`. Check each license file before using.

| Need | Use | License (as researched) | Notes |
|---|---|---|---|
| Customer chat inbox with human handoff | **Chatwoot** | MIT (check the `enterprise/` folder) | Has Facebook, Instagram, WhatsApp channels. No TikTok DM channel. |
| AI chat, tool calls, streaming | **Vercel AI SDK** | Apache-2.0 | Fits Next.js |
| AI actions that wait for approval | **LangGraph** (or AI SDK + a "pending actions" table) | MIT | |
| AI memory and search over seller data | **pgvector** in Supabase | PostgreSQL | No extra database |
| AI quality tracking and tests | **Langfuse**, **promptfoo** | MIT | Test Taglish replies before release |
| Forecasting | **statsforecast**, **Chronos-2** | Apache-2.0 | |
| Charts | **Tremor** or Recharts | Apache-2.0 / MIT | |
| Filipino-language model (optional, later) | **SEA-LION** | Varies by variant | Use hosted Claude/OpenAI first |

Avoid for the product itself: **n8n** (license forbids offering it to paying clients; fine for our internal automations), **Dify** (multi-tenant use needs written permission), **Flowise** (archived), **Typebot** editor (FSL forbids selling access).

There is no ready-made open-source connector we can rely on for Shopee or TikTok Shop in the Philippines. We write these connectors ourselves against the official APIs.

---

## 6. How the pieces connect

```
Seller's browser (Next.js on Vercel)
   │  sign in with Google / email (Supabase Auth)
   ▼
Next.js server routes ──► Supabase Postgres (row-level security per business)
   │                          ▲
   │                          │ writes orders, payouts, ad spend
   ▼                          │
Sync workers (every few minutes) ── Shopee / TikTok Shop / Lazada / Meta Ads / TikTok Ads / couriers
   │
   ▼
AI service (Vercel AI SDK + Claude/OpenAI) ── reads profit tables, writes "suggested actions"
   │
   ▼
Owner approves in the app ──► action runs ──► audit log
```

---

## 7. Who and how much (rough)

- **Team for the first version:** 1 full-stack developer (Next.js + Supabase), 1 part-time developer for integrations and AI, Kenneth on product and pilot sellers, part-time designer. Migs can own one area (for example integrations).
- **Monthly running cost at pilot stage:** Supabase Pro (about $25/month) and Vercel Pro (about $20 per team member a month, needed once we charge sellers), AI API usage, email/SMS and a domain. Expect a few thousand pesos a month at pilot volume; check current pricing before budgeting.
- **Time:** about 4 months to a paid pilot if approvals come through on time. CSV import keeps us moving if they do not.

These are estimates, not quotes.

---

## 8. Biggest risks

| Risk | What we do |
|---|---|
| Platform approval is slow or refused | CSV import works for every channel; apply early with complete business papers |
| API limits or rule changes | Sync health screen, retries, keep CSV backup |
| Wrong profit numbers | Profit math in SQL with tests; "Verified" vs "Estimated" labels; pilot sellers check against their own count |
| AI says something wrong | AI only uses real data, owner approves actions, audit log and Undo |
| Data privacy | Row-level security, encrypted tokens, privacy policy, Data Privacy Act compliance, breach process |
| Platform data rules | Shopee, TikTok and Meta limit how buyer data may be stored and used, and may ask for a security questionnaire or audit. Keep only the buyer data we need, and read each platform's data policy before going live. |
| Running Chatwoot ourselves | It is a separate server to host, update and back up. Start with Messenger and Instagram through Chatwoot only when the chat AI phase begins. |

---

## 9. Decisions Kenneth needs to make before Phase 0

1. **Who builds it:** hire a developer, Migs, an agency, or a developer working with AI coding tools.
2. **Monthly budget** for the build and for running costs.
3. **Business registration status:** which papers already exist (needed for every platform application).
4. **Domain name** for the product.
5. **First channels for the pilot:** for example Shopee + TikTok Shop + J&T.
6. **Pilot sellers:** 3 to 5 names who will share last month's files.
7. **Other verticals:** keep the database ready for several business types (as in the login mockup), but build only e-commerce until the pilot works.

## 10. Next 2 weeks checklist

- [ ] Business registration papers ready (DTI/SEC, BIR, bank)
- [ ] Buy domain, set up business email
- [x] Draft privacy policy, terms and data deletion page (in the app; needs a lawyer's review)
- [ ] Create Google Cloud project and OAuth consent screen
- [ ] Start Meta Business verification and create a Meta developer app
- [ ] Register in TikTok Shop Partner Center (Southeast Asia) as an app developer
- [ ] Register on Shopee Open Platform (Philippines)
- [ ] Open a PayMongo or Xendit account
- [x] Set up Next.js + Supabase in this repository, with CI (Phase 0)
- [ ] Create the Supabase dev project and the Vercel project, then add the keys (see `web/README.md`)
- [ ] Line up 3 to 5 pilot sellers who will share last month's CSV files

## Sources checked on 2026-12-16
- Meta Marketing API access and authorization: https://developers.facebook.com/docs/marketing-api/access/ and https://developers.facebook.com/docs/marketing-api/get-started/authorization
- Meta permissions reference: https://developers.facebook.com/docs/permissions
- TikTok Shop app setup (third-party guide): https://developers.apideck.com/connectors/tiktok/docs/application_owner+oauth_credentials
- Shopee Open Platform setup (Odoo guide): https://www.odoo.com/documentation/19.0/applications/sales/sales/shopee_connector/setup.html
