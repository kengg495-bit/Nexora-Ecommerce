// Move-in Assistant: matches the columns of any spreadsheet to what Verity needs, on the first upload.
// Three steps, best first: the known column names (guessMapping), similar names including Taglish
// words, then what the cells look like (phone numbers, dates, status words, payment words).
// Runs in the browser, instantly, with no paid AI and nothing sent anywhere. A person confirms.

import { normalizePhone } from "../encode.ts";
import { guessMapping, guessStatus, KINDS, normHeader, parseDate, type ImportKind } from "./imports.ts";

export type FoundBy = "name" | "similar" | "content";
export type MoveInResult = {
  fields: Record<string, string>;
  /** How each matched field was found, with a short reason for the person checking. */
  how: Record<string, { by: FoundBy; why: string }>;
};

/** Extra words people use for each field, including Taglish. Lower case. */
const EXTRA: Record<string, string[]> = {
  ref: ["order #", "order code", "po number", "invoice no", "invoice number", "transaction id", "txn id"],
  date: ["petsa", "date ordered", "order placed", "purchase date", "date of order", "created"],
  product: ["produkto", "item description", "variation name", "goods", "particulars"],
  qty: ["dami", "ilan", "bilang", "pcs", "piraso", "no of items", "number of items", "count", "pieces"],
  unit_price: ["presyo", "halaga", "presyo bawat isa", "srp", "amount per item", "price per piece", "unit cost to buyer"],
  status: ["estado", "order state", "remarks status"],
  payment: ["bayad", "paraan ng bayad", "mop", "payment mode", "cod/prepaid"],
  customer_name: ["pangalan", "buyer", "client", "client name", "full name", "consignee", "receiver"],
  customer_phone: ["cp", "cp number", "cp no", "cellphone", "cell no", "mobile number", "numero", "contact no", "tel", "telephone", "phone no"],
  province: ["probinsya", "lalawigan"],
  city: ["lungsod", "bayan", "city municipality"],
  courier: ["shipped via", "delivery partner", "forwarder", "3pl"],
  tracking: ["tracking", "tracking code", "waybill no", "airway bill"],
  discount: ["diskwento", "less", "promo"],
  shipping_fee_charged: ["sf", "shipping", "delivery charge", "padala fee"],
  shipping_cost: ["courier cost", "shipping expense"],
  platform_fee: ["commission", "commission fee total"],
  collection_fee: ["cod fee", "handling fee"],
  return_shipping: ["rts charge", "return charge"],
  settled_amount: ["remitted", "net payout", "amount received"],
  settled_on: ["date remitted", "payout"],
  name: ["produkto", "pangalan ng produkto", "item"],
  price: ["presyo", "selling"],
  cost: ["puhunan", "kapital", "cost per piece", "supplier price"],
  amount: ["gastos", "spent"],
  campaign: ["campaign", "adset"],
};

const tokens = (s: string) => normHeader(s).replace(/[^a-z0-9#]+/g, " ").trim().split(" ").filter(Boolean);

/** How alike two column names are, from 0 to 1 (shared words over all words). */
function similarity(a: string, b: string) {
  const ta = new Set(tokens(a));
  const tb = new Set(tokens(b));
  if (!ta.size || !tb.size) return 0;
  const shared = [...ta].filter((t) => tb.has(t)).length;
  return (2 * shared) / (ta.size + tb.size);
}

/** Share of non-empty sample cells that pass a test. */
function share(cells: unknown[], test: (s: string) => boolean) {
  const filled = cells.map((c) => (c instanceof Date ? c.toISOString() : String(c ?? "").trim())).filter(Boolean);
  if (filled.length < 2) return 0;
  return filled.filter(test).length / filled.length;
}

const PAYMENT_WORD = /\b(cod|cop|cash on delivery|gcash|maya|paymaya|bank|prepaid|paid|card|online)\b/i;
const TRACKING = /^(?=.*\d)(?=.*[a-z])[a-z0-9-]{10,22}$|^\d{12,20}$/i;

/** What the cells of a column look like, for the fields that can be told apart by content. */
const CONTENT_TESTS: Record<string, { test: (s: string) => boolean; min: number; why: string }> = {
  customer_phone: { test: (s) => /^09\d{9}$/.test(normalizePhone(s)), min: 0.6, why: "the cells look like PH mobile numbers" },
  date: { test: (s) => parseDate(s) !== null && !/^\d{1,4}$/.test(s), min: 0.7, why: "the cells look like dates" },
  settled_on: { test: (s) => parseDate(s) !== null && !/^\d{1,4}$/.test(s), min: 0.7, why: "the cells look like dates" },
  status: { test: (s) => guessStatus(s) !== null, min: 0.6, why: "the cells are delivery status words" },
  payment: { test: (s) => PAYMENT_WORD.test(s), min: 0.6, why: "the cells are payment words like COD or GCash" },
  tracking: { test: (s) => TRACKING.test(s.replace(/\s/g, "")), min: 0.7, why: "the cells look like tracking numbers" },
};

/** Suggests a column for every field it can, never using one column twice. */
export function assistMapping(kind: ImportKind, headers: string[], rows: unknown[][]): MoveInResult {
  const fields: Record<string, string> = { ...guessMapping(kind, headers) };
  const how: MoveInResult["how"] = {};
  for (const key of Object.keys(fields)) how[key] = { by: "name", why: `the column is called “${fields[key]}”` };
  const used = new Set(Object.values(fields));
  const free = () => headers.filter((h) => h && !used.has(h));
  const take = (key: string, col: string, by: FoundBy, why: string) => {
    fields[key] = col;
    used.add(col);
    how[key] = { by, why };
  };

  // 2. Similar names, including Taglish words.
  for (const f of KINDS[kind].fields) {
    if (fields[f.key]) continue;
    const words = [...f.guesses, ...(EXTRA[f.key] ?? [])];
    let best = "";
    let bestScore = 0;
    for (const h of free()) {
      const n = normHeader(h);
      for (const w of words) {
        const score = n === w ? 1 : similarity(n, w);
        if (score > bestScore) {
          best = h;
          bestScore = score;
        }
      }
    }
    // 0.75 needs most words to match, so "Shipping cost" is not taken for "shipping fee".
    if (best && bestScore >= 0.75) take(f.key, best, "similar", `“${best}” is a similar name`);
  }

  // 3. What the cells look like (first 50 rows).
  const sample = rows.slice(0, 50);
  for (const f of KINDS[kind].fields) {
    const rule = CONTENT_TESTS[f.key];
    if (fields[f.key] || !rule) continue;
    let best = "";
    let bestShare = 0;
    for (const h of free()) {
      const i = headers.indexOf(h);
      const s = share(sample.map((r) => r[i]), rule.test);
      if (s > bestShare) {
        best = h;
        bestShare = s;
      }
    }
    if (best && bestShare >= rule.min) take(f.key, best, "content", `in “${best}”, ${rule.why}`);
  }

  return { fields, how };
}
