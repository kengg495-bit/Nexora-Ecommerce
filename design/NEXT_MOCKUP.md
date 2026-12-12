# Next mockup backlog

Features to add in the next round of mockups. Status: **Agreed** means Kenneth approved it; **Idea** means it is still up for discussion.

Source research: `reports/Nexora Philippine ecommerce market research.md`.

---

## 1. Trend Radar (Agreed)

Replaces and expands the current "Product research" view in `admin.html`.

**Goal:** answer the seller's hardest question, "What should I sell next?", and give them a reason to open Nexora every week.

**What it shows per trending item**
- Trend signal and direction (rising, peaking, fading)
- Estimated market price
- **Estimated profit per order after platform fees, shipping, RTS and ads** (uses the profit engine; this is the difference from other trend tools)
- **Saturation score** (how many sellers already sell it)
- Suggested supplier and estimated starting capital
- Content idea for TikTok / Facebook

Example card copy: "Lip oil is trending, but 300 sellers already sell it and your estimated profit is ₱38 per order. Tinted sunscreen: 40 sellers, ₱95 per order."

**Data sources (legal check required before building)**
- TikTok Creative Center (public trends; check terms for automated use)
- Google Trends (confirm whether an official API is available)
- Meta Ad Library (commercial-ad API access is limited)
- Anonymized, aggregated sales data across Nexora sellers, with client consent and no re-identification (Data Privacy Act). This is the long-term moat.
- Do **not** scrape Shopee, Lazada or TikTok Shop. It breaks their terms and risks partner approval.

**Wording rules**
- Never promise a "sure win". Use "signal" or "opportunity".

**Plan placement**
- Starter: top 10 trends each week
- Growth: full Trend Radar with profit estimate and saturation score
- Professional: alerts for the seller's own categories and supplier matching

---

## 2. Profit Leak Audit (Agreed)

Free lead magnet and onboarding step. The seller uploads a Shopee / TikTok Shop / Lazada settlement file. Nexora shows how much money leaked last month and where (fees, RTS, ads, underpriced items).

Pitch: "Your ₱1,499 is smaller than what you lose each month to RTS and wrong pricing. We show you where."

Also needs a public **"Why Nexora pays for itself"** page with an ROI calculator.

---

## 3. Ideas to discuss

| # | Idea | Why sellers would pay monthly |
|---|------|------------------------------|
| 3.1 | **"Kita kahapon" daily brief** at 8 AM on Messenger / Viber | A daily habit. Sellers live in Messenger and Viber, not email. |
| 3.2 | **Fee change watcher** | Platform fees changed several times in 2025. It alerts the seller and lists products that became unprofitable, with a suggested new price. |
| 3.3 | **COD risk check** | Flags buyers with past RTS, and AI chat asks risky buyers to confirm or prepay. Cuts RTS losses. |
| 3.4 | **Sale-day simulator** (11.11, 12.12, payday sales) | "If I join this voucher at 10% off, do I still make money?" Run 3–6 weeks before sale days. |
| 3.5 | **Cash flow calendar** | Shows when COD remittances and platform payouts arrive, and warns before cash runs short. |
| 3.6 | **Live selling assistant** for TikTok / Facebook Live | Script ideas, live stock counter, comment-to-order capture. |
| 3.7 | **Seller benchmark** | Compares the seller's margin, RTS rate and reply speed with anonymized peers in the same category. |
| 3.8 | **BIR-ready export** to JuanTax / Taxumo | Clean records for the 1% withholding and annual filing, without building tax filing ourselves. |
| 3.9 | **Restock forecast** | Predicts stockouts before sale days using sales history (statsforecast / Chronos-2). |
| 3.10 | **Sync health and status page** | Shows "last synced" per store and any platform outage. Builds trust. |

All numbers used in marketing must be validated with pilot sellers first.
