# Phase 4.5: move the database to Singapore (step-by-step guide)

Written 2026-12-20. Why: the live Supabase project **Nexora-Ecommerce** is in **eu-west-1 (Ireland)**, while the
website runs in **Singapore** and the users are in the Philippines. Every database question crosses that distance,
several times per page. Moving the database to **ap-southeast-1 (Singapore)** should make pages several times faster.

## What is in the live database today (checked 2026-12-20, read-only count)
2 users, 2 businesses, 2 memberships, 0 orders, 0 products, 0 AI feed items, 0 waitlist, 0 files, 0 Google logins.

**Decision proposed: fresh start.** Nothing of value needs copying. The new project gets every migration, the owner
signs up again and re-creates the business. This avoids copying login data between projects (the riskiest part of
a normal move). If real orders exist by the time of the move, stop and plan a data copy instead.

## Before you start
- **Free plan limit:** the NEXORA organization already has 2 projects (Nexora-Ecommerce and NEXORA PROJECT PHASE1).
  The free plan allows 2 active projects, so **pause or delete NEXORA PROJECT PHASE1 first** (if it is not used),
  or the new project cannot be created. Deleting is permanent; pausing can be undone.
- Pick a time when nobody is using the site (the switch takes about 30–60 minutes; the old project keeps working
  until the last step).
- Keep the old project untouched for at least 2 weeks after the move, in case something must be checked.

## Steps (who does what)

| # | Who | Step |
|---|---|---|
| 1 | Owner | Supabase → NEXORA → **New project**. Name: `verity-sg`. Region: **Southeast Asia (Singapore)**. Make a strong database password and save it in your password manager (never in chat). |
| 2 | Claude (with you watching) | In the new project's SQL editor, run the 11 files in `supabase/migrations/` **in order** (oldest first). Then run a read-only check: tables, the `packing-proof` bucket and its 3 rules exist. |
| 3 | Owner | Project Settings → **JWT Keys**: check that the project uses the new **asymmetric (ECC/RSA) signing key** (default on new projects). This is what makes the faster login check (getClaims) skip the trip to Supabase Auth. |
| 4 | Owner | Authentication → **URL Configuration**: Site URL `https://verity-web-seven.vercel.app`; Redirect URLs: `https://verity-web-seven.vercel.app/**` and `http://localhost:3000/**`. |
| 5 | Owner | Authentication → **Sign In / Providers → Google**: turn on, paste the Google client ID and secret (from Google Cloud Console). In Google Cloud Console → Credentials → the OAuth client → **Authorized redirect URIs**, add the new project's callback (`https://<new-ref>.supabase.co/auth/v1/callback`). Skip if Google sign-in is not used yet. |
| 6 | Owner | Copy the new **Project URL** and **publishable key** (Project Settings → API). In **Vercel → verity-web → Settings → Environment Variables**, replace `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for Production and Preview. Also in `web/.env.local` on this PC. Never paste keys in chat. |
| 7 | Owner | Vercel → Deployments → **Redeploy** the latest production deployment (environment variables only apply after a redeploy). |
| 8 | Owner + Claude | Sign up again on the live site, create the business, invite staff again. Claude checks: login, Home, Orders board, My queue, Stock, packing photo upload with a test order, then deletes the test order. |
| 9 | Claude | Measure: page times before vs after (same pages). Write the result in HANDOFF.md. |
| 10 | Owner (after 2 weeks) | Pause or delete the old Ireland project. |

**If something goes wrong at step 7–8:** put the old URL and key back in Vercel and redeploy. The old project is
unchanged, so the site works as before. Nothing is lost.

## Also in Phase 4.5 (no owner account needed, or free accounts)
- **getClaims login check** (done in branch `feature/fast-base`): reads the signed-in person from the login token.
  Same safety, no trip to Supabase Auth once the project uses an asymmetric key (step 3).
- **Error tracking:** a free Sentry account (owner creates it; Claude adds the code; the key goes in Vercel only).
- **Uptime check:** a free monitor (e.g. UptimeRobot or Better Stack) pinging the site every 5 minutes, emailing the owner.
- **Staging:** after the move, the old Ireland project can become a test copy for trying SQL before live (or a
  second free project if the plan allows).
- **Later, before the first paying seller:** Supabase Pro (daily backups, no pausing) and Vercel Pro.
