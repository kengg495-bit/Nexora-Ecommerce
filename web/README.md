# Nexora web app

Next.js 16 (App Router) + Supabase. This is Phase 0 and Phase 1 of `docs/BUILD_PLAN.md`:
accounts, Google sign-in, business setup, team roles, invites, activity log, waitlist and draft legal pages.

## What works

| Area | Pages |
| --- | --- |
| Sign in | `/login`, `/signup`, `/forgot-password`, `/account/password`, Google sign-in, `/auth/callback` |
| Set up | `/onboarding`: online sellers create a shop (14-day trial); logistics, clinic and real estate join a waitlist |
| Business | `/b/[id]` home, `/team` (invite link, change role, remove), `/settings`, `/activity` (owner and admin only) |
| Join a team | `/invite/[token]`: works only for the invited email, for 7 days, once |
| Legal drafts | `/privacy`, `/terms`, `/data-deletion` (must be reviewed by a lawyer) |

Who can do what is enforced in the database with row level security, not only in the pages.
See `supabase/migrations/`.

## Run it on your computer

1. Install Node 22 and the [Supabase CLI](https://supabase.com/docs/guides/local-development) (needs Docker).
2. From the repo root: `supabase start`. It applies every file in `supabase/migrations/` and prints an API URL and a publishable key.
3. `cp web/.env.example web/.env.local` and paste those two values.
4. `cd web && npm install && npm run dev`, then open http://localhost:3000.

Locally, confirmation emails are caught by Mailpit (http://localhost:54324).
Google sign-in locally also needs `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` and `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` in your shell before `supabase start`.

## Put it online (dev first, production only after Kenneth approves)

1. **Supabase**: create a project (region Singapore). Link and push the migrations:
   `supabase link --project-ref <ref>` then `supabase db push`.
2. **Google**: in Google Cloud Console create an OAuth client (Web application).
   Authorized redirect URI: `https://<ref>.supabase.co/auth/v1/callback`.
   Paste the client ID and secret in Supabase → Authentication → Sign In / Providers → Google.
3. **Supabase URLs**: Authentication → URL Configuration. Site URL = your Vercel address.
   Add `https://<your-domain>/auth/callback` and `http://localhost:3000/auth/callback` to Redirect URLs.
4. **Vercel** (Hobby plan is free but for non-commercial use only; move to Pro before charging customers):
   import the repo, set Root Directory to `web`, and add the variables from `.env.example`
   (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL`).
5. **Email**: Supabase's built-in email is rate-limited. Before real users, set up custom SMTP
   (for example Resend) in Authentication → Emails.

Until the Supabase variables are set, every page shows a yellow "Supabase is not connected yet" notice.

## Checks

```bash
npm run lint
npx next typegen && npx tsc --noEmit
npm run build
```

Database rules (plain Postgres, no Supabase needed): `supabase/tests/run_local.sh`.

End-to-end (real Supabase Auth and PostgREST in Docker, real browser): see `e2e/local-backend.sh` and
`e2e/flow.cjs`. CI runs all three on every push (`.github/workflows/ci.yml`).

## Notes for developers

- Next.js 16: route protection lives in `src/proxy.ts` (formerly `middleware`). `cookies()` and `params` are async.
  Read `node_modules/next/dist/docs/` before using an API you have not used in this version.
- Always create a new Supabase client per request (`src/lib/supabase/server.ts`). Trust `getUser()` /
  `getClaims()`, never `getSession()`, on the server.
- Invites have no email sending yet: the owner copies the link and sends it on Messenger or Viber.
