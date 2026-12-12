# Next mockup backlog

Features for the mockups. Status: **Built** means it is in the v2 mockups (`admin.html`, `staff.html`); **Agreed** means Kenneth approved it but it is not built yet.

Source research: `reports/Nexora Philippine ecommerce market research.md`.

---

## 1. Trend Radar (Built)

Replaces the "Product research" view in `admin.html`, and is also in `staff.html`. Each trend has a product picture and a short sample video preview so owners and staff understand it at a glance. Staff see the same trends, can pick up video tasks, and can ask the owner to order a sample; only the owner can add products.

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

## 2. Profit Leak Audit (Agreed, not built yet)

Free lead magnet and onboarding step. The seller uploads a Shopee / TikTok Shop / Lazada settlement file. Nexora shows how much money leaked last month and where (fees, RTS, ads, underpriced items).

Pitch: "Your ₱1,499 is smaller than what you lose each month to RTS and wrong pricing. We show you where."

Also needs a public **"Why Nexora pays for itself"** page with an ROI calculator.

---

## 3. The 10 ideas (all Built in v2)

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

### Where each idea lives in the v2 mockups

| # | Admin (`admin.html`) | Staff (`staff.html`) |
|---|----------------------|----------------------|
| 3.1 Daily brief | Overview, "Daily brief" phone preview (Messenger, Viber or Email) | Orders, "Your 8 AM brief" |
| 3.2 Fee change watcher | Profit and expenses, "Fee watch" | AI rail: Fee Watcher tells staff about new prices |
| 3.3 COD risk check | Orders, "COD risk check" with rules | Order cards show return risk; AI rail |
| 3.4 Sale-day simulator | Sale planner (new page) | – |
| 3.5 Cash flow calendar | Cash flow (new page) | – |
| 3.6 Live selling assistant | Live selling (new page) | Live selling (new page) |
| 3.7 Seller benchmark | Reports, "How you compare" | – |
| 3.8 BIR-ready export | Reports, "BIR-ready records" | – |
| 3.9 Restock forecast | Inventory, "Restock forecast" | – |
| 3.10 Sync health | Integrations, "Sync health", plus the top bar pill | Top bar pill |

### Making AI activity easy to understand (v2)

- Every AI helper has a name, a colour, an icon and a one-line job ("Spots risky COD orders").
- Every AI card says, in plain words, what it saw and what it did, with a status: **Done by AI** (with Undo), **Needs your OK**, **Working…** (Reading data → Checking → Deciding) or **For your info**.
- "Why?" opens the reason; a green tag shows the effect in pesos.
- The AI panel can be filtered by helper. Overview and the staff Orders page show "Your AI team right now".
