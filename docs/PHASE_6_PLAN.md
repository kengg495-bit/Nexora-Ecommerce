# Phase 6: Free audit + onboarding

Written 2026-12-22. Roadmap: `docs/VERITY_STUDY_2026-12-20.md` section 5.

**Goal:** a stranger signs up alone, with no help from us, and sees something worth money in **10 minutes**.
**Done when:** a fresh account on a phone reaches its own Profit Leak Audit in under 10 minutes, tested end to end.
**Owner's task:** choose the final name and domain (decision only; buying it costs money and waits for your OK).

Why: the top reason people cancel small-business software is not using it enough. The first 10 minutes decide that.

## Pieces (one PR each, in this order)

### 6.1 Profit Leak Audit page (the "wow" page)
- New page `/b/[id]/audit`: one screen that answers "where is my money leaking?" for the last 30 days.
- Shows: real profit vs sales, money lost to returns (RTS), platform fees, losing products, money to claim
  (Money Recovery), products with no cost yet. Each line says Verified or Estimated and links to the page that fixes it.
- Top line: "Verity found ₱X you can act on" (losing products + money to claim + RTS cost).
- Print / save as PDF (print styles), so the owner can show a partner.
- Owner, admin, finance only (money rules).

### 6.2 Try it with a sample shop
- On a new, empty business: button "Try with a sample shop". One SQL function fills fake orders, products, costs and
  a payout report (fake names only), all marked as sample.
- Banner while sample data is in: "This is sample data. Remove it when you upload your own." One click removes it all.
- Lets a stranger see the audit before they find their own export.

### 6.3 Getting started checklist on Home
- Card on Home for a new business: 1 Upload orders → 2 Add product costs → 3 Upload a payout report →
  4 See your Profit Leak Audit → 5 Invite your team. Steps tick themselves from real data.
- Hides when all done, or the owner can hide it.
- After sign-up and "Set up your business", the owner lands on step 1, not an empty dashboard.

### 6.4 Export guides in the upload wizard
- Short "How to export this" steps for Shopee, TikTok Shop and Facebook/own sheet, plus J&T / Flash / LBC payout
  reports, right next to the file picker. Links to the sample files already in `/samples`.
- Clear messages when a file looks wrong ("This looks like a products file, not orders").

### 6.5 Help banners
- One small "What is this page?" tip at the top of each main page (Home, Orders, Profit Guard, Cash flow,
  Money Recovery, Stock). Each can be closed and stays closed (saved per user).

### 6.6 Landing page hook
- Home page (`/`) and sign-up talk about the free **Profit Leak Audit**: "Upload last month's Shopee or TikTok
  export, see your real profit and leaks in 10 minutes. No card."
- Sign-up keeps the visitor's goal, so after setup they go straight to the checklist.

### 6.7 Stranger test
- End-to-end test: new account → set up business → sample shop → audit → remove sample → upload sample files →
  audit shows numbers. Then a manual test on a phone with a timer.
- Write results in HANDOFF.md. Phase 6 is done when this passes on live.

## Not in Phase 6
- Prices and plan limits (Phase 8 Billing). Real pilot sellers (Phase 7). Store connections (Phase 10).
