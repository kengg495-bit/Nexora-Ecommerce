# Phase 5: Owner money truth (plan)

Written 2026-12-22. Goal (from docs/VERITY_STUDY_2026-12-20.md): **the owner sees real profit and the money
to recover, without asking us.** Each piece below is one pull request: live, tested (unit + database + e2e),
checked on a phone, written in HANDOFF.md.

| # | Piece | What the owner gets | Needs from the owner |
|---|---|---|---|
| 5.1 | **Costs import fix** (PR #17) | The products-and-costs file works after an orders upload, so profit counts the real cost | OK to run one SQL file on live |
| 5.2 | **"Verity saved you" box** on Home | Money found this month: recovery claims won, refused COD avoided (risk check), fees caught. One honest number with a "how we counted" link | — |
| 5.3 | **Profit Guard: products that lose money** | Per product after fees, shipping and RTS: "you lose ₱X per order on Sunblock"; suggested price that keeps the target margin (math, no AI) | Target margin (default 30%) |
| 5.4 | **Platform fees 2026** | Shopee / TikTok Shop / Lazada commission + transaction + shipping fee tables by category; profit uses them when the file has no fee column; a warning when a platform changes fees | Confirm which platforms and categories they sell in |
| 5.5 | **Cash flow calendar** | Next 30 days: money coming in (remittances due by courier schedule) vs going out (ad spend pace, expenses); "cash dip on Jan 14" warning | Usual payout days per courier/platform (defaults given) |
| 5.6 | **Money Recovery matching** | Remittance report lines matched to orders automatically: short-paid, missing, and double-charged fees become claim cases | — |
| 5.7 | **Ctrl K search** | Type an order number, buyer, tracking number, product or page name and jump there | — |
| 5.8 | **Daily Brief email** (8 AM) | Yesterday's sales, profit, problems, and "watch two things" — template text, free | An email sending account (e.g. Resend, free tier) and a domain to send from |

Order: 5.1 → 5.2 → 5.3 → 5.4 → 5.5 → 5.6 → 5.7 → 5.8 (the email piece last because it waits on the domain).

Phase 4.5 leftovers that run alongside (owner accounts, no code risk): Sentry (error alerts), an uptime monitor,
Google sign-in on the Singapore project, Preview environment variables in Vercel, retire the old Ireland project
around 2027-01-05.
