# Nexora web app

Next.js 16 (App Router) + Supabase. This is Phases 0–2 of `docs/BUILD_PLAN.md`:
accounts, Google sign-in, business setup, team roles, invites, activity log, waitlist, draft legal pages,
file uploads (CSV and Excel) and the profit dashboard.

## What works

| Area | Pages |
| --- | --- |
| Sign in | `/login`, `/signup`, `/forgot-password`, `/account/password`, Google sign-in, `/auth/callback` |
| Set up | `/onboarding`: online sellers create a shop (14-day trial); logistics, clinic and real estate join a waitlist |
| Profit | `/b/[id]` home (profit, money still owed, weekly chart, best and losing products), `/orders`, `/products`, `/costs` (ads and expenses) |
| Uploads | `/b/[id]/import`: orders, courier or payout reports, products and costs, ad spend. Sample files in `public/samples/` |
| Business | `/team` (invite link, change role, remove), `/settings`, `/activity` (owner and admin only) |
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

Hosting is **Cloudflare Workers** (free plan allows commercial use) through the OpenNext adapter.
GitHub Pages cannot run this app: it only serves static files, and the app needs a server for sign-in.

1. **Supabase**: create a project (region Singapore) and run the migrations, either with
   `supabase link --project-ref <ref>` + `supabase db push`, or by pasting the files in `supabase/migrations/`
   (in order) into the SQL Editor. Run each file on its own: a later file uses a value an earlier one adds.
2. **Google**: in Google Cloud Console create an OAuth client (Web application).
   Authorized redirect URI: `https://<ref>.supabase.co/auth/v1/callback`.
   Paste the client ID and secret in Supabase → Authentication → Sign In / Providers → Google.
3. **Cloudflare**: Workers & Pages → Create → Import a repository → pick this repo.
   - Project name: `nexora-web` (must match `name` in `wrangler.jsonc`)
   - Root directory: `web`
   - Build command: `npm run cf:build`
   - Deploy command: `npx opennextjs-cloudflare deploy`
   - Build variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and
     `NEXT_PUBLIC_SITE_URL`. They are baked in at build time, so change them here and rebuild.
   The site appears at `https://nexora-web.<your-subdomain>.workers.dev`. A custom domain can be added later.
4. **Supabase URLs**: Authentication → URL Configuration. Site URL = the Cloudflare address.
   Add `https://<that address>/auth/callback` and `http://localhost:3000/auth/callback` to Redirect URLs.
5. **Email**: Supabase's built-in email only reaches your Supabase team members and is rate-limited. Before real
   users, set up custom SMTP (for example Resend) in Authentication → Emails.

From a computer you can also deploy by hand: `npx wrangler login`, then `npm run deploy`
(with the variables in `.env.local`). `npm run preview` runs the built app on the Workers runtime locally.

Free plan limits to keep in mind: 100,000 requests a day and a 3 MB (compressed) app. The app is about 1.5 MB now.

Until the Supabase variables are set, every page shows a yellow "Supabase is not connected yet" notice.

## Checks

```bash
npm run lint
npm test           # unit tests for parsing money, dates and columns
npx next typegen && npx tsc --noEmit
npm run build
npm run cf:build   # the Cloudflare Workers bundle
```

Database rules (plain Postgres, no Supabase needed): `supabase/tests/run_local.sh`.

End-to-end (real Supabase Auth and PostgREST in Docker, real browser): see `e2e/local-backend.sh` and
`e2e/flow.cjs` (accounts and teams) and `e2e/phase2.cjs` (uploads and profit). CI runs all of these on every push; the end-to-end job runs the app on the Workers runtime (`.github/workflows/ci.yml`).

## Notes for developers

- Next.js 16: route protection lives in `src/proxy.ts` (formerly `middleware`). `cookies()` and `params` are async.
  Read `node_modules/next/dist/docs/` before using an API you have not used in this version.
- Always create a new Supabase client per request (`src/lib/supabase/server.ts`). Trust `getUser()` /
  `getClaims()`, never `getSession()`, on the server.
- Invites have no email sending yet: the owner copies the link and sends it on Messenger or Viber.
