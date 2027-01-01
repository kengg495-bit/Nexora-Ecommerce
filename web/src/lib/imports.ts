// What each kind of upload contains, how columns are guessed, and how cells become clean values.
// Used by the browser (guessing, preview) and the server (the real conversion before saving).
// Pure functions only: no database, no React.

import { parseMoney } from "./money.ts";

export type ImportKind = "orders" | "settlement" | "products" | "ad_spend";

export type FieldDef = {
  key: string;
  label: string;
  help?: string;
  required?: boolean;
  type: "text" | "date" | "money" | "int" | "status";
  /** Lower-case column names that usually hold this field, best first. */
  guesses: string[];
};

export const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "shipped",
  "delivered",
  "refused",
  "failed_delivery",
  "unclaimed",
  "returned_to_seller",
  "cancelled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "Pending",
  confirmed: "Confirmed / to ship",
  shipped: "Shipped / in transit",
  delivered: "Delivered",
  refused: "Refused by buyer (RTS)",
  failed_delivery: "Failed delivery (RTS)",
  unclaimed: "Unclaimed (RTS)",
  returned_to_seller: "Returned to seller (RTS)",
  cancelled: "Cancelled",
};

export const KINDS: Record<ImportKind, { title: string; help: string; fields: FieldDef[] }> = {
  orders: {
    title: "Orders",
    help: "Order export from Shopee, TikTok Shop, Lazada, or your own order sheet. One row per item is fine.",
    fields: [
      { key: "ref", label: "Order number", required: true, type: "text",
        guesses: ["order id", "order no", "order no.", "order number", "order sn", "order_id", "order_sn", "reference", "ref", "order"] },
      { key: "date", label: "Order date", required: true, type: "date",
        guesses: ["order date", "order creation date", "created time", "order created time", "order time", "created at", "date", "transaction date"] },
      { key: "product", label: "Product name", required: true, type: "text",
        guesses: ["product name", "item name", "product", "item", "product title", "sku name", "description"] },
      { key: "qty", label: "Quantity", help: "Blank = 1", type: "int",
        guesses: ["quantity", "qty", "pcs", "units", "item quantity"] },
      { key: "unit_price", label: "Price per piece", required: true, type: "money",
        guesses: ["deal price", "unit price", "sku unit original price", "price", "selling price", "item price", "original price"] },
      { key: "sku", label: "SKU", type: "text",
        guesses: ["sku", "seller sku", "sku reference no.", "sku id", "parent sku", "variation sku"] },
      { key: "status", label: "Order status", help: "Blank = pending", type: "status",
        guesses: ["order status", "status", "delivery status", "shipping status"] },
      { key: "payment", label: "Payment method", type: "text",
        guesses: ["payment method", "payment", "mode of payment", "payment type", "payment option"] },
      { key: "customer_name", label: "Buyer name", type: "text",
        guesses: ["buyer name", "customer name", "customer", "recipient", "receiver name", "recipient name", "name", "buyer username"] },
      { key: "customer_phone", label: "Buyer phone", type: "text",
        guesses: ["phone number", "phone", "contact number", "mobile", "contact", "recipient phone"] },
      { key: "province", label: "Province", type: "text", guesses: ["province", "region", "state"] },
      { key: "city", label: "City", type: "text", guesses: ["city", "municipality", "city/municipality", "town"] },
      { key: "courier", label: "Courier", type: "text",
        guesses: ["shipping provider", "courier", "logistics", "shipping option", "carrier", "delivery option"] },
      { key: "tracking", label: "Tracking number", type: "text",
        guesses: ["tracking number", "tracking number*", "tracking no", "tracking id", "waybill", "waybill number", "awb"] },
      { key: "discount", label: "Discount / voucher (you paid)", type: "money",
        guesses: ["seller voucher", "seller discount", "discount", "voucher", "seller rebate"] },
      { key: "shipping_fee_charged", label: "Shipping fee the buyer paid", type: "money",
        guesses: ["shipping fee paid by buyer", "buyer paid shipping fee", "shipping fee", "delivery fee", "shipping charged"] },
      { key: "shipping_cost", label: "Shipping you paid the courier", type: "money",
        guesses: ["actual shipping fee", "shipping cost", "courier fee", "seller shipping fee", "freight"] },
      { key: "platform_fee", label: "Marketplace fees", type: "money",
        guesses: ["commission fee", "platform fee", "transaction fee", "service fee", "marketplace fee", "fees", "total fees"] },
      { key: "campaign", label: "Campaign, video or vlogger", help: "Same name as in your ads", type: "text",
        guesses: ["campaign name", "campaign", "ad campaign", "utm campaign", "vlogger", "vlogger name", "video name"] },
    ],
  },
  settlement: {
    title: "Courier or payout report",
    help: "Delivery results and remittances from J&T, Flash, LBC, Ninja Van, or a marketplace payout report. Matched to your orders by order or tracking number.",
    fields: [
      { key: "ref", label: "Order or tracking number", required: true, type: "text",
        guesses: ["tracking number", "waybill", "waybill number", "awb", "tracking no", "order id", "order no", "order number", "reference"] },
      { key: "status", label: "Delivery status", type: "status",
        guesses: ["status", "delivery status", "parcel status", "remarks"] },
      { key: "collection_fee", label: "COD / collection fee", type: "money",
        guesses: ["cod fee", "collection fee", "cod service fee", "cod charge", "cod handling fee"] },
      { key: "shipping_cost", label: "Shipping fee charged to you", type: "money",
        guesses: ["shipping fee", "freight", "delivery fee", "shipping cost", "total shipping fee"] },
      { key: "return_shipping", label: "Return (RTS) fee", type: "money",
        guesses: ["return fee", "rts fee", "return shipping fee", "return freight"] },
      { key: "settled_amount", label: "Amount remitted / paid out", type: "money",
        guesses: ["remitted amount", "remittance amount", "amount remitted", "net amount", "payout amount", "settlement amount", "net cod"] },
      { key: "settled_on", label: "Remittance / payout date", type: "date",
        guesses: ["remittance date", "remitted date", "date remitted", "payout date", "settlement date", "release date"] },
    ],
  },
  products: {
    title: "Products and costs",
    help: "Your product list. Cost is what one piece costs you. Only the owner or an admin can set costs.",
    fields: [
      { key: "name", label: "Product name", required: true, type: "text",
        guesses: ["product name", "name", "item name", "product", "item", "description"] },
      { key: "sku", label: "SKU", type: "text", guesses: ["sku", "seller sku", "sku code", "code"] },
      { key: "price", label: "Selling price", type: "money", guesses: ["selling price", "price", "srp", "retail price"] },
      { key: "cost", label: "Cost per piece", type: "money",
        guesses: ["cost", "unit cost", "cost price", "capital", "puhunan", "cogs", "landed cost", "buying price"] },
    ],
  },
  ad_spend: {
    title: "Ad spend",
    help: "Daily spend export from Meta Ads Manager or TikTok Ads. One row per day (and campaign).",
    fields: [
      { key: "date", label: "Day", required: true, type: "date",
        guesses: ["day", "date", "reporting starts", "reporting date", "stat time"] },
      { key: "amount", label: "Amount spent", required: true, type: "money",
        guesses: ["amount spent (php)", "amount spent", "spend", "cost", "total spend", "amount"] },
      { key: "campaign", label: "Campaign", type: "text",
        guesses: ["campaign name", "campaign", "ad set name", "ad name"] },
    ],
  },
};

export const SOURCES = [
  { value: "shopee", label: "Shopee", marketplace: true },
  { value: "tiktok", label: "TikTok Shop", marketplace: true },
  { value: "lazada", label: "Lazada", marketplace: true },
  { value: "facebook", label: "Facebook / Messenger", marketplace: false },
  { value: "instagram", label: "Instagram", marketplace: false },
  { value: "website", label: "Own website", marketplace: false },
  { value: "other", label: "Other", marketplace: false },
] as const;

export const AD_PLATFORMS = [
  { value: "meta", label: "Meta (Facebook / Instagram)" },
  { value: "tiktok", label: "TikTok" },
  { value: "google", label: "Google" },
  { value: "shopee", label: "Shopee ads" },
  { value: "lazada", label: "Lazada ads" },
  { value: "other", label: "Other" },
] as const;

export const PAYMENT_DEFAULTS = [
  { value: "cod", label: "Cash on delivery (COD)" },
  { value: "cop", label: "Cash on pickup (COP)" },
  { value: "prepaid", label: "Paid before shipping (GCash, bank, card)" },
  { value: "credit_terms", label: "Pay later (credit terms)" },
] as const;

/** Lower-case, single spaces, no surrounding punctuation: "Order ID*" -> "order id". */
export function normHeader(h: string) {
  return String(h ?? "")
    .replace(/^﻿/, "")
    .toLowerCase()
    .replace(/[_\s]+/g, " ")
    .replace(/[*:]+$/g, "")
    .trim();
}

/** The file's identity for remembering mappings: its column names in order. */
export function headerKey(headers: string[]) {
  return headers.map(normHeader).join("|").slice(0, 2000);
}

/**
 * Best guess of which column holds each field. Each column is used at most once. Exact names are matched for every
 * field first, so a loose match ("name") cannot take a column another field knows exactly ("campaign name").
 */
export function guessMapping(kind: ImportKind, headers: string[]): Record<string, string> {
  const normalized = headers.map(normHeader);
  const fields = KINDS[kind].fields;
  const found = new Map<string, number>();
  const pass = (fits: (header: string, guess: string) => boolean) => {
    for (const f of fields) {
      if (found.has(f.key)) continue;
      const used = new Set(found.values());
      for (const g of f.guesses) {
        const at = normalized.findIndex((h, n) => !used.has(n) && fits(h, g));
        if (at < 0) continue;
        found.set(f.key, at);
        break;
      }
    }
  };
  pass((h, g) => h === g);
  pass((h, g) => g.length >= 4 && h.includes(g));
  return Object.fromEntries(fields.filter((f) => found.has(f.key)).map((f) => [f.key, headers[found.get(f.key)!]]));
}

const STATUS_WORDS: [OrderStatus, string[]][] = [
  ["delivered", ["delivered", "completed", "complete", "received", "order received", "success", "successful", "done", "paid out", "settled", "remitted"]],
  ["cancelled", ["cancelled", "canceled", "cancel", "cancellation", "void"]],
  ["refused", ["refused", "rejected", "buyer refused", "refused to accept"]],
  ["failed_delivery", ["failed delivery", "failed", "undelivered", "delivery failed", "failed attempt", "problematic"]],
  ["unclaimed", ["unclaimed", "not claimed", "not picked up"]],
  ["returned_to_seller", ["returned", "return", "rts", "return to sender", "returned to sender", "returned to seller", "return to seller", "returning", "return to shipper"]],
  ["shipped", ["shipped", "in transit", "to receive", "shipping", "out for delivery", "picked up", "on delivery", "for delivery", "dispatched", "intransit"]],
  ["confirmed", ["confirmed", "to ship", "ready to ship", "processed", "processing", "packed", "awaiting shipment", "awaiting collection", "ready for pickup"]],
  ["pending", ["pending", "unpaid", "to pay", "new", "open", "awaiting payment", "for confirmation"]],
];

/** Status word from a file -> our status, or null when unknown. */
export function guessStatus(value: string): OrderStatus | null {
  const v = normHeader(value).replace(/[-]/g, " ");
  if (!v) return null;
  for (const [status, words] of STATUS_WORDS) if (words.includes(v)) return status;
  for (const [status, words] of STATUS_WORDS) if (words.some((w) => w.length > 4 && v.includes(w))) return status;
  return null;
}

/** Payment text -> payment method. Marketplace orders are always paid out by the marketplace. */
export function normalizePayment(value: string, marketplace: boolean, fallback: string) {
  if (marketplace) return "marketplace";
  const v = normHeader(value).replace(/-/g, " ");
  if (!v) return fallback;
  if (/(^|\b)(cod|cash on delivery)\b/.test(v)) return "cod";
  if (/(^|\b)(cop|cash on pick ?up)\b/.test(v)) return "cop";
  if (/(credit|terms|utang|pay later|invoice)/.test(v)) return "credit_terms";
  if (/(gcash|maya|paymaya|bank|card|paypal|prepaid|paid|online|transfer|qr|instapay|pesonet)/.test(v)) return "prepaid";
  return "other";
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

function iso(y: number, m: number, d: number) {
  if (y < 100) y += 2000;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/**
 * A date cell -> "YYYY-MM-DD". Accepts 2026-12-01 (with or without time), 2026/12/01,
 * 12/01/2026 (month first, the Philippine habit; switches to day first when the first number is over 12,
 * or when dayFirst is set), "Dec 1, 2026", "1 Dec 2026", and Excel serial numbers.
 */
export function parseDate(input: unknown, dayFirst = false): string | null {
  if (input === null || input === undefined) return null;
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : iso(input.getFullYear(), input.getMonth() + 1, input.getDate());
  }
  const s = String(input).trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (m) {
    const a = +m[1], b = +m[2], y = +m[3];
    return dayFirst || a > 12 ? iso(y, b, a) : iso(y, a, b);
  }
  m = s.match(/^([a-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})/i);
  if (m && MONTHS[m[1].slice(0, 3).toLowerCase()]) return iso(+m[3], MONTHS[m[1].slice(0, 3).toLowerCase()], +m[2]);
  m = s.match(/^(\d{1,2})\s+([a-z]{3,9})\.?,?\s+(\d{4})/i);
  if (m && MONTHS[m[2].slice(0, 3).toLowerCase()]) return iso(+m[3], MONTHS[m[2].slice(0, 3).toLowerCase()], +m[1]);
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    // Excel serial date (days since 1899-12-30)
    const dt = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(s)) * 86_400_000);
    return iso(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  }
  return null;
}

export type ImportOptions = {
  source?: string; // orders: sales channel; settlement: report name
  platform?: string; // ad_spend
  defaultPayment?: string; // orders
  dayFirst?: boolean;
};

export type Mapping = {
  fields: Record<string, string>; // field key -> column name
  statusValues?: Record<string, OrderStatus>; // file word (normalized) -> status
};

export type RowError = { row: number; ref?: string | null; message: string };

function cell(row: unknown[], columns: string[], column: string | undefined) {
  if (!column) return undefined;
  const i = columns.indexOf(column);
  if (i < 0) return undefined;
  const v = row[i];
  if (v === null || v === undefined) return undefined;
  if (v instanceof Date) return v;
  const s = String(v).trim();
  return s === "" ? undefined : s;
}

/**
 * Turn raw rows into the clean rows the database functions expect.
 * Rows that cannot be read are returned as errors with their spreadsheet row number
 * (header = row 1, so the first data row is row 2).
 */
export function buildRows(
  kind: ImportKind,
  columns: string[],
  rows: unknown[][],
  mapping: Mapping,
  options: ImportOptions,
): { rows: Record<string, string | number>[]; errors: RowError[] } {
  const fields = KINDS[kind].fields;
  const out: Record<string, string | number>[] = [];
  const errors: RowError[] = [];
  const marketplace = SOURCES.find((s) => s.value === options.source)?.marketplace ?? false;

  rows.forEach((raw, i) => {
    const rowNo = i + 2;
    if (raw.every((v) => v === null || v === undefined || String(v).trim() === "")) return;
    const rec: Record<string, string | number> = { row: rowNo };
    let ref: string | null = null;
    try {
      for (const f of fields) {
        const v = cell(raw, columns, mapping.fields[f.key]);
        if (v === undefined) {
          if (f.required) throw new Error(`${f.label} is empty`);
          continue;
        }
        switch (f.type) {
          case "text":
            rec[f.key] = String(v).slice(0, 300);
            if (f.key === "ref") ref = String(v);
            break;
          case "date": {
            const d = parseDate(v, options.dayFirst);
            if (!d) throw new Error(`${f.label}: cannot read date "${String(v)}"`);
            rec[f.key] = d;
            break;
          }
          case "money": {
            const c = parseMoney(v);
            if (c === null) break;
            // Fees and costs in exports are sometimes shown as negative numbers; we store the size.
            rec[f.key] = Math.abs(c);
            break;
          }
          case "int": {
            const n = Number(String(v).replace(/,/g, ""));
            if (!Number.isInteger(n) || n <= 0) throw new Error(`${f.label}: "${String(v)}" is not a whole number above 0`);
            rec[f.key] = n;
            break;
          }
          case "status": {
            const word = normHeader(String(v));
            const st = mapping.statusValues?.[word] ?? guessStatus(String(v));
            if (!st) throw new Error(`unknown status "${String(v)}" — choose what it means in the status list`);
            rec[f.key] = st;
            break;
          }
        }
      }
      if (kind === "orders") {
        if (rec.qty === undefined) rec.qty = 1;
        rec.channel = options.source ?? "other";
        rec.payment = normalizePayment(String(rec.payment ?? ""), marketplace, options.defaultPayment ?? "cod");
        if (rec.unit_price === undefined) throw new Error("Price per piece is empty");
      }
      if (kind === "ad_spend") rec.platform = options.platform ?? "other";
      if (kind === "settlement" && (rec.settled_amount === undefined) !== (rec.settled_on === undefined)) {
        // A remittance needs both the amount and the date; keep the rest of the row.
        delete rec.settled_amount;
        delete rec.settled_on;
      }
      out.push(rec);
    } catch (e) {
      errors.push({ row: rowNo, ref, message: e instanceof Error ? e.message : String(e) });
    }
  });
  return { rows: out, errors };
}

/** Distinct status words in the mapped status column, for the "what does this mean" list. */
export function statusWords(columns: string[], rows: unknown[][], column: string | undefined) {
  const counts = new Map<string, { word: string; count: number }>();
  if (!column) return [];
  const i = columns.indexOf(column);
  if (i < 0) return [];
  for (const r of rows) {
    const v = r[i];
    if (v === null || v === undefined || String(v).trim() === "") continue;
    const key = normHeader(String(v));
    const e = counts.get(key) ?? { word: String(v).trim(), count: 0 };
    e.count++;
    counts.set(key, e);
  }
  return [...counts.entries()]
    .map(([key, e]) => ({ key, word: e.word, count: e.count, guess: guessStatus(e.word) }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 40);
}
