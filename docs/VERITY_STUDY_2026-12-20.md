# Verity study: the Nexora concept, the market, speed and the plan to a finished product

Written 2026-12-20, after PR #14 (packing proof photo) went live. Research only: nothing live was changed.
Sources: the Nexora mockup (`Downloads/Nexora.zip`: admin, staff, partner, HQ, analytics and login screens),
`docs/VERITY_ROADMAP.md`, the code in `web/` and `supabase/`, and web research (links at the end).

---

## 1. The Nexora concept in one page

**Promise:** "Revenue is not profit. This is what you actually keep." Nexora (now Verity) is the back office of a
Philippine online seller who sells on Shopee, TikTok Shop, Lazada and chat (Messenger, Instagram), mostly COD.
It shows the owner the **real money**, finds **money that is owed** to them, and gives **staff a simple daily
workflow**, with a team of AI helpers that do routine work and ask before anything risky.

**Four kinds of people use it (the mockup has one screen set for each):**

| Who | What they get | Mockup file |
|---|---|---|
| Owner | Home (what you kept, what needs you, money to get back), profit, cash flow, recovery, ads, team, AI settings | `admin.html` |
| Staff | Orders to confirm/pack/ship, chats handed over by AI, packing proof, stock counts, shipments | `staff.html` |
| Partner (co-owner) | Same verified numbers, read-only; locked months; approves the other owner's withdrawals | `admin.html` partner mode |
| Nexora team (us) | Clients by plan, ready to upgrade, needs attention, support chats, system health, connections | `platform.html` |

**Six rules that run through every screen:**
1. **Verified vs Estimated.** A number is "Verified" only when it matches a real courier remittance or platform payout.
2. **Every peso of cost counts:** product cost, platform fees, COD fee, shipping, returns (RTS), packaging, ads.
3. **AI does the routine, people approve the risky.** Each AI card is *Done by AI (Undo)*, *Needs your OK*,
   *Working…* or *For your info*. "Nexora never changes your store without your approval."
4. **Staff never see profit or costs.** Roles decide what each person sees.
5. **Proof for everything:** packing photo/video and weight, blind stock counts, audit trail with a name on each change.
6. **Plain words + Taglish.** Every page has a help banner with 2 to 4 steps. The chatbot replies in friendly Taglish.

**Plans in the mockup:** Starter ₱1,499 (300 orders, 2 channels, 2 users, monthly AI report), Growth ₱3,999
(1,500 orders, 5 channels, 5 users, weekly AI reports and alerts), Professional ₱7,999 (5,000 orders, unlimited
channels, 15 users, several brands, daily AI reports), Enterprise on request. 14-day trial.

---

## 2. Every AI in the mockup, and what Verity should really build

The mockup shows **19 AI helpers** (14 in `commerce.js` + 5 in `workspace.js`, plus Ask and Price Helper).
That is too many names for a seller to remember. Several do the same kind of work. Below, each mockup helper is
mapped to **9 Verity agents**, with what it really does, whether it needs paid AI, and its status.

| Verity agent | Mockup helpers it covers | What it does (the mockup example) | Paid AI needed? | Status |
|---|---|---|---|---|
| **1. Order Encoder** | (Encode an order) | Chat or screenshot → order form; person saves | No (free reader); Gemini makes it better | **Live** (Phase 3) |
| **2. COD Risk Check** | Risk Checker | Flags buyers who refused before, bad phone, risky area; drafts a "Reply YES" message; Pending until confirmed | No (rules) | **Live** (Phase 4). Sending the message is Phase 8 |
| **3. Move-in Assistant** | Move-in Assistant, Data Checker | Matches columns of any upload (Taglish names), checks imported remittance files ("matched 93 of 96") | No (rules) | **Live** (Phase 4). Data-check summary: small add |
| **4. Money Recovery** | Recovery Agent, Fee Watcher (wrong fees) | Finds unpaid, underpaid, lost returns; drafts claim with proof (packing photo) | No (rules + SQL) | **Live** (PR #11). Needs remittance matching to be strong |
| **5. Daily Brief** | Financial Analyst (weekly summary), Ops Monitor, AI weekly summary | 8 AM: yesterday's sales, profit, problems, "watch two things"; RTS spike by area | Template = free; nicer wording = AI | Phase 5 |
| **6. Profit Guard** | Fee Watcher, Price Helper, Ads Analyst, Cash Planner | Fee changes, products that became unprofitable, suggested price that keeps margin, ads that lose money after RTS, cash dip warning | No (math). AI only explains | Phase 5 (fees, price, cash), Phase 10 (ads) |
| **7. Ask Verity** | Ask Nexora (Ctrl K) | Finds pages; answers "how much did we make last week?" from SQL | Search = free; questions = cheap AI | Phase 5 (search), later (questions) |
| **8. Staff Checker** | Staff Checker, Inventory Monitor | Packed with no photo, count mismatch, stock runs out in N days, reorder suggestion | No (rules) | Phase 4 has the data; checks in Phase 5/10 |
| **9. Chat Responder** | Customer Service, Store Sync (chat orders) | Answers price/stock/delivery in Taglish, takes orders, hands hard chats to staff | Yes (AI) | Phase 8. Biggest cost and risk |

**Cut or postpone (not needed to sell the product):**
- **Trend Scout, Product Research, suppliers, competitor prices** → postpone. Data sources are hard to get legally,
  and they do not save the seller money this month.
- **Creative Assistant / Creative Studio (videos, hooks)** → postpone. Needs GPU money; many free tools already do it
  (CapCut, Canva). Keep only "Write description with AI" later.
- **Live Assistant / live selling console** → postpone. Small group of sellers, complex.
- **Tax Helper** → keep only a simple "accountant pack" export (sales, fees, expenses per month). No auto-downloading
  of BIR forms.
- **Store analytics demo (`dashboard.html`)** → not a separate product; its useful charts go into Home.

**Why fewer, rule-based agents is right:** our budget is ₱0 for AI right now, and the agents that save money
(COD Risk, Money Recovery, Profit Guard, Staff Checker) are **math and rules**, not language. Paid AI is only
needed for Chat Responder and for nicer wording. This keeps the monthly cost per seller near zero.

---

## 3. Selling Verity: why an e-commerce owner would pay every month

### The competition (what the seller already has for free)
- **BigSeller** has a free plan for up to about 1,500 orders a month across 3 stores, with official connections to
  Shopee, Lazada, TikTok Shop PH. Paid plans start around RM129/month (≈₱1,700). Ginee and others are similar.
- These tools are strong at **order management, listing and stock sync**. That is a crowded, free market.

**Conclusion: do not sell Verity as an order manager.** A seller will not pay ₱3,999 for what BigSeller gives free.
Sell Verity as **"the tool that finds and saves your money"**. The order board, stock and packing exist so the money
numbers are true, not as the main product.

### The money a seller loses today (what Verity saves)
Figures from the research are rough (mostly from vendors), so use them as ranges:
- **COD returns (RTS):** typical COD return rates in the Philippines are quoted at 15–30%; well-run sellers aim for
  under 15%. Prepaid returns are about 3–5%. Each RTS costs shipping both ways plus damaged items.
- **Platform fees changed again in 2026:** Shopee added a Seller Growth Support Fee (1–1.5%) and a mandatory
  platform shipping fee (5.6% / 4.48%, capped) in May 2026, on top of an 8.5–10.5% commission, a 2.24% transaction
  fee and a ₱5 order fee. Total fees on a ₱1,000 order are often 17–20%. Many sellers still price with old fees.
- **Unpaid and underpaid remittances, lost returns:** couriers and platforms rarely tell you. Someone has to check.

**Example to show in the sales pitch (illustration, not a promise):** a seller with 1,000 COD orders a month, 20%
RTS and ₱120 lost per return loses ₱24,000 a month to returns. Cutting RTS from 20% to 16% with COD Risk Check saves
₱4,800. One recovered lost parcel or underpaid remittance of ₱1,500 a month plus a price fix on one product that was
losing money easily covers a ₱1,499 subscription several times.

### What makes them subscribe and stay
Research on subscription cancellations in Southeast Asia: the top reason is **not using it enough** (about 41%),
more than price. Small-business software has high churn, and good onboarding lowers it. So:

1. **Show the peso value every month.** A "Verity saved you" box on Home and in the Daily Brief: money recovered,
   RTS avoided (estimated, clearly labeled), losing products fixed. This is the #1 reason to renew.
2. **A free hook that proves it in 10 minutes:** the **Profit Leak Audit** (already in the mockup backlog). The seller
   uploads last month's Shopee/TikTok export; Verity shows real profit, losing products and possible claims. No card.
3. **Daily habit:** the 8 AM Daily Brief (email first, Messenger later) brings the owner back every day without
   opening the app. Staff use the board daily, so the account stays alive.
4. **Trust:** Verified vs Estimated, never wrong numbers, nothing sent without approval, data export anytime.
5. **Easy to pay:** card and Maya through PayMongo (documented); GCash recurring is not confirmed, so offer GCash as a
   monthly invoice the owner pays by link. Failed payments are a known cause of churn, so send reminders.
6. **Local support in Taglish**, fast. The mockup's HQ chat shows the real questions ("How do I import J&T
   remittance?", "Can staff use it on their phone?").

### Suggested pricing change (for the owner to decide)
The mockup prices (₱1,499 / ₱3,999 / ₱7,999) are high next to free order tools. Suggestion:
- **Free:** Profit Leak Audit once + 1 user, 50 orders/month, profit view only. Brings sign-ups.
- **Starter ₱999:** up to 500 orders, 3 users, COD Risk, Money Recovery, Daily Brief.
- **Growth ₱2,499:** up to 2,000 orders, 8 users with roles, partner view, store connections when ready.
- **Pro ₱4,999+:** several brands, chat responder AI allowance, priority support.
- Yearly = 2 months free. First 5 pilot sellers free for 2 months in exchange for feedback and a testimonial.
Test with real sellers before fixing prices: ask "would you pay ₱999 for this?" after they see their own audit.

---

## 4. Speed and reliability: what to fix and what is needed

### Biggest finding: the database is far away
The Supabase project **Nexora-Ecommerce** is in **eu-west-1 (Ireland)**, while the website runs in **Singapore**
(PR #8) and the users are in the Philippines. Every database question travels Singapore ↔ Ireland (about 160–180 ms
each way and back). A page does several of these one after another (check login, list my businesses, then the page
data). The layout and the page each call `requireMembership` (login check + business list), so one page can wait
for 6 or more trips: **about 1 second spent only on distance.**

**Fix (best, do it now while there is almost no real data):** create a new Supabase project in
**ap-southeast-1 (Singapore)**, run all migrations, move the few real rows, switch the environment variables.
Expected: each trip drops to about 5–20 ms; pages feel 3–5x faster. Risk: a short planned switch; needs the owner
(new project, new keys in Vercel, Google sign-in settings). Cheaper temporary option: move the Vercel functions to
`dub1` (Ireland) so server ↔ database is near; only one long trip per page remains (browser ↔ server).

### Other speed work (after the move)
1. **Login check without a network trip:** use Supabase `getClaims()` (checks the login token locally) instead of
   `getUser()` on every page, where safe.
2. **One membership lookup per request:** the earlier `cache()` attempt broke redirects (see HANDOFF). Redo it with
   a per-request store that is cleared after deleting a business, and test the redirect cases in e2e.
3. **Fewer, combined queries:** Home and board pages already run in parallel; add small SQL functions (one call)
   for Home numbers.
4. **Indexes** on the columns pages filter by (business_id + status + date). Check slow queries in Supabase.
5. **Measure:** log page time on the server; Vercel Speed Insights (free tier) for real users.
6. **Phone-first:** PWA (installable, opens fast), small images (packing photos already shrunk), no big libraries on
   staff pages.

### Reliability: what a paid product needs
| Need | Why | Cost |
|---|---|---|
| Supabase **Pro** | Free projects **pause after a week without activity** and have no daily backups | about $25/month |
| Vercel **Pro** | Hobby plan is for non-commercial use only | about $20/month per member |
| Daily backups + one **restore test** | A seller's money records must never be lost | included in Supabase Pro |
| Error tracking (Sentry free tier) | Know about crashes before sellers tell us | ₱0 to start |
| Uptime check (free monitor) every 5 min | Know when the site is down | ₱0 |
| Status/help page + support chat | Trust | ₱0 |
| Staging project for testing SQL before live | Avoid breaking the live board (like the PR #14 order rule) | free tier |
| Data export for each seller | Trust; required for a fair subscription | build once |

Budget before the first paying seller: about **$45–50 a month** (≈₱2,600–2,900). Two Starter subscriptions cover it.

---

## 5. The plan: phases in order to the finished product

Changes from the old roadmap: **speed and billing move earlier**, **pilot sellers come before big features**, and
**Creatives, Trend Radar and Live selling move to "later"**. Each phase ends with something a seller can use.

| # | Phase | What is in it | Done when | Owner's tasks |
|---|---|---|---|---|
| 4 | **Staff daily work** (finish) | PWA (install on phone), My queue for the shift, real packing photo test | Staff can run a full day on a phone | Test with one real order |
| 4.5 | **Fast and safe base** | Move database to Singapore; `getClaims`; one membership lookup; Sentry + uptime; staging project; backups plan | Pages under ~1 s on phone data; errors reported | Approve the move; create the Singapore project |
| 5 | **Owner money truth** | Home like the mockup (3 time ranges, alerts, payments); **Verity saved you** box; Daily Brief (email); Profit Guard (fees by platform 2026, price helper, unprofitable products); cash flow calendar; Ctrl K search; remittance matching for Money Recovery | Owner sees real profit and money to recover without asking us | Email sending service + domain |
| 6 | **Free audit + onboarding** | Profit Leak Audit sign-up hook; guided first upload; sample files; help banners | A stranger gets value in 10 minutes alone | Choose the final name/domain |
| 7 | **Pilot sellers** | 3–5 real sellers free for 2 months; check their numbers by hand; fix what confuses them | 3 sellers use it weekly and say they would pay | Find the sellers |
| 8 | **Billing** | Trial → plans, PayMongo (card, Maya), GCash by invoice link, plan limits, reminders; Supabase Pro + Vercel Pro | First paid subscription | DTI/BIR registration, PayMongo account |
| 9 | **COD confirmation by chat** | Messenger connection; COD Risk Check sends the "Reply YES" message after approval; then Chat Responder (drafts first) | Fewer RTS on pilot sellers | Meta business verification (start now: takes weeks) |
| 10 | **Store connections** | Shopee, then TikTok Shop, then Lazada and couriers; sync health; CSV stays as backup | Orders arrive without uploads | Shopee/TikTok/Lazada developer applications (start now) |
| 11 | **Grow** | Ads Analyst (CSV first), restock forecast, partner view, accountant pack, our HQ console (simple) | Growth and Pro plans have clear extras | — |
| 12 | **Launch** | Security review, load test, restore test, support process, open sign-ups | Public launch | — |
| Later | Creative Studio, Trend Radar, Live selling, benchmarks | Only if pilot sellers ask for them | — | Budget for video worker |

**Rule for every phase:** a phase is done only when it is live, tested (unit + database + end-to-end), checked on
a phone, and written in HANDOFF.md.

---

## 6. Things to start now (they take weeks and cost nothing)
1. Meta business verification + developer app (Messenger) → needed for Phase 9.
2. Shopee Open Platform and TikTok Shop Partner Center applications → Phase 10. Both need business registration.
3. DTI registration and BIR → needed for billing (Phase 8) and the platform applications.
4. List 5 seller friends who sell COD on Shopee/TikTok → pilot (Phase 7).
5. Decide the final brand name and buy the domain → email, Meta review, policy pages.

---

## Sources
- BigSeller free plan and channels: https://selleraihub.com/bigseller-review-2026-best-free-all-in-one-for-shopee-lazada-sellers/ ,
  https://blog.dorismarketting.com/best-tiktok-shop-erp-management-software/ ,
  https://www.bigseller.com/blog/articleDetails/4465/best-ecommerce-management-software-for-filipino-sellers-2026.htm
- COD return rates: https://www.egrow.com/en/blog/philippines-cod-ecommerce-2026 ,
  https://www.cloudecommerce.com/blog/how-to-reduce-cod-rto-rates-in-the-philippines-7-proven-strategies-for-2026/ ,
  https://www.china-fulfillment.com/news-cod-ecommerce-southeast-asia.html
- Shopee PH fees 2026: https://shiply.ph/pages/shopee-fees-guide-philippines ,
  https://www.dataglasslabs.com/blog/shopee-seller-fees ,
  https://www.bigseller.com/blog/articleDetails/shopee-seller-fees-taxes-philippines-2026.4957.htm ,
  https://tipidnation.com/blog/tiktok-shop-vs-shopee-vs-lazada-seller-guide-philippines
- Subscription churn: https://www.revenuecat.com/blog/growth/subscription-app-churn-reasons-how-to-fix ,
  https://fastspring.com/?p=24526 , https://stripe.com/resources/more/preventing-subscription-cancelations-in-japan
- Recurring payments in PH: https://www.paymongo.com/products/accept-payments/subscriptions ,
  https://docs.paymongo.com/docs/payment-acceptance-subscriptions , https://www.paymongo.com/blog/bsp-updates-2026 ,
  https://dev-forum.maya.ph/t/stripe-equivalent-solutions/456
