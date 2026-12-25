// Platform fees for Shopee and TikTok Shop, used when an order file has no fee column.
// The database (order_profit) does the math; this file holds the defaults, their sources,
// and the form parsing. Facebook, Instagram and website orders have no platform fee.

export const FEES_CHECKED = "December 22, 2026";

export type PlatformKey = "shopee" | "tiktok";

export type PlatformFees = {
  shopee_fee_bps: number;
  shopee_order_fee_centavos: number;
  tiktok_fee_bps: number;
  tiktok_order_fee_centavos: number;
};

export const DEFAULT_FEES: PlatformFees = {
  shopee_fee_bps: 1274,
  shopee_order_fee_centavos: 500,
  tiktok_fee_bps: 894,
  tiktok_order_fee_centavos: 500,
};

export const PLATFORMS: { key: PlatformKey; label: string; parts: string; note: string; sellerCenter: string }[] = [
  {
    key: "shopee",
    label: "Shopee",
    parts: "Commission about 9.5% (8.5–10.5% by category) + transaction fee 2.24% + Seller Growth Support 1%, plus ₱5 per order.",
    note: "If you use Shopee's shipping program, add its Platform Shipping Fee (5.6%, up to ₱100 per item). Shopee Mall rates differ.",
    sellerCenter: "Shopee Seller Centre → Finance → My Income shows your real fees.",
  },
  {
    key: "tiktok",
    label: "TikTok Shop",
    parts: "Commission 6.7% (TikTok's default; 5–7.3% by category) + transaction fee 2.24%, plus ₱5 per order.",
    note: "Affiliate creator commissions are not included: add them if you pay creators on every sale.",
    sellerCenter: "TikTok Shop Seller Center → Finance → Statements shows your real fees.",
  },
];

/** "12.74" (percent) -> 1274 basis points; null when not a number from 0 to 50. */
export function parseFeePercent(v: unknown) {
  const s = String(v ?? "").trim().replace("%", "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [w, f = ""] = s.split(".");
  const bps = Number(w) * 100 + Number((f + "00").slice(0, 2));
  return bps <= 5000 ? bps : null;
}

/** "5" or "5.50" (pesos) -> centavos; null when not a number from 0 to 1,000. */
export function parseOrderFee(v: unknown) {
  const s = String(v ?? "").trim().replace(/^₱/, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [w, f = ""] = s.split(".");
  const c = Number(w) * 100 + Number((f + "00").slice(0, 2));
  return c <= 100000 ? c : null;
}

/** Estimated fee on one order, same rule as the database: % of the order total plus the per-order fee. */
export function estimateFee(orderTotalCentavos: number, feeBps: number, orderFeeCentavos: number) {
  return Math.round((Math.max(0, orderTotalCentavos) * feeBps) / 10000) + orderFeeCentavos;
}

export const isDefault = (f: PlatformFees) =>
  (Object.keys(DEFAULT_FEES) as (keyof PlatformFees)[]).every((k) => Number(f[k]) === DEFAULT_FEES[k]);
