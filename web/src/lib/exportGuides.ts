// Phase 6.4: "How to get this file" steps next to the file picker, and a hint when a file looks like another kind.
// Platform menus change often, so the steps name what to look for (Export, Download) and say so.

import { guessMapping, KINDS, type ImportKind } from "./imports.ts";

export type Guide = { title: string; steps: string[]; note?: string };

const SHEET_STEPS = [
  "Google Sheets: File → Download → Microsoft Excel (.xlsx) or Comma-separated values (.csv).",
  "Excel: File → Save As → choose .xlsx or CSV.",
  "The first row should be the column names. One row per item is fine.",
];

const ORDER_GUIDES: Record<string, Guide> = {
  shopee: {
    title: "From Shopee Seller Centre",
    steps: [
      "Open Seller Centre on a computer (the export is easier there than in the app).",
      "Go to Orders → My Orders and pick the date range, for example last month.",
      "Click Export, wait for the file to be ready, then click Download.",
      "Upload the .xlsx file here as it is. Do not edit the columns.",
    ],
  },
  tiktok: {
    title: "From TikTok Shop Seller Center",
    steps: [
      "Open Seller Center on a computer.",
      "Go to Orders → Manage orders and pick the date range.",
      "Click Export, then download the file from the export list.",
      "Upload the file here as it is.",
    ],
    note: "Exported files may only stay in the export list for a short time, so download it right away.",
  },
  lazada: {
    title: "From Lazada Seller Center",
    steps: [
      "Open Seller Center on a computer.",
      "Go to Orders → Manage Orders and pick the date range.",
      "Click Export (choose all fields if asked), then download the file.",
      "Upload the file here as it is.",
    ],
  },
  website: {
    title: "From your website",
    steps: [
      "Open your store admin and find the Orders page.",
      "Look for Export or Download and choose CSV or Excel for the dates you want.",
      "Upload the file here as it is.",
    ],
  },
  sheet: {
    title: "From your own order sheet",
    steps: [
      "Facebook, Messenger and Instagram have no order export, so use the sheet where you list your orders.",
      "It needs at least: order number, date, product, price. Quantity, status, courier and tracking number help too.",
      ...SHEET_STEPS,
    ],
    note: "No sheet? Use Encode an order to add orders one by one.",
  },
};

const PAYOUT_GUIDES: Guide[] = [
  {
    title: "Courier COD remittance (J&T, Flash, LBC, Ninja Van and others)",
    steps: [
      "Open your courier's seller portal or app and look for COD remittance, settlement or financial report.",
      "Pick the dates and download it as Excel or CSV.",
      "It needs the waybill or tracking number and the amount remitted. COD fee and return fee columns help too.",
    ],
    note: "Can't find it? Ask your courier branch or account manager for the COD remittance report with waybill numbers.",
  },
  {
    title: "Shopee payouts",
    steps: ["Seller Centre → Finance → My Income → find the income report or statement and download it for the dates you want."],
  },
  {
    title: "TikTok Shop payouts",
    steps: ["Seller Center → Finance → Statements (or Settlements) → Export, then download it from the export list."],
    note: "TikTok exports by settlement date, so pick a range a little after your order dates.",
  },
  {
    title: "Lazada payouts",
    steps: ["Seller Center → Finance → Account Statements → download the transaction details for the period."],
  },
];

const PRODUCT_GUIDES: Guide[] = [
  {
    title: "Your product list with costs",
    steps: [
      "Any sheet with: product name, SKU, selling price and cost (puhunan) per piece.",
      "Use the same SKU or product name as in your orders, so Verity can match them.",
      ...SHEET_STEPS,
    ],
    note: "Only a few products? Type the costs on the Products page instead.",
  },
];

const AD_GUIDES: Record<string, Guide> = {
  meta: {
    title: "From Meta Ads Manager (Facebook / Instagram)",
    steps: [
      "Open Ads Manager on a computer and pick the date range.",
      "Click Breakdown → By time → Day, so each row is one day.",
      "Click Export (or Reports → Export table data) and choose .csv or .xlsx.",
    ],
  },
  tiktok: {
    title: "From TikTok Ads Manager",
    steps: [
      "Open Ads Manager → Reporting and create a report with Date as the dimension and Cost as the metric.",
      "Pick the date range and click Export.",
    ],
  },
  other: {
    title: "From your ads account",
    steps: [
      "Open the ads report, show one row per day, and export it as CSV or Excel.",
      "It needs the day and the amount spent. Campaign name helps too.",
    ],
  },
};

/** The steps to show next to the file picker. */
export function exportGuides(kind: ImportKind, source: string, platform: string): Guide[] {
  if (kind === "orders") return [ORDER_GUIDES[source] ?? ORDER_GUIDES.sheet];
  if (kind === "settlement") return PAYOUT_GUIDES;
  if (kind === "products") return PRODUCT_GUIDES;
  return [AD_GUIDES[platform] ?? AD_GUIDES.other];
}

const ORDER: ImportKind[] = ["orders", "settlement", "products", "ad_spend"];

/** Short names for the wrong-file hint: "This looks like a products file, not orders." */
export const KIND_NOUN: Record<ImportKind, string> = {
  orders: "orders",
  settlement: "payout report",
  products: "products",
  ad_spend: "ad spend",
};

/**
 * Names the kind a file looks like when it is not the chosen one: either the chosen kind is missing a
 * required column, or another kind fits and explains far more of the file's columns. Headers only.
 */
export function suggestKind(chosen: ImportKind, headers: string[]): ImportKind | null {
  const cols = headers.filter((h) => h.trim()).length || 1;
  const fit = (k: ImportKind) => {
    const m = guessMapping(k, headers);
    return { ok: KINDS[k].fields.filter((f) => f.required).every((f) => m[f.key]), cover: Object.keys(m).length / cols };
  };
  const mine = fit(chosen);
  let best: { kind: ImportKind; cover: number } | null = null;
  for (const k of ORDER) {
    if (k === chosen) continue;
    const f = fit(k);
    if (f.ok && (!best || f.cover > best.cover)) best = { kind: k, cover: f.cover };
  }
  // The other kind must explain at least half of the file, so a lone "Name" column does not count as a products file.
  if (!best || best.cover < 0.5) return null;
  if (!mine.ok) return best.kind;
  return best.cover >= mine.cover + 0.4 ? best.kind : null;
}
