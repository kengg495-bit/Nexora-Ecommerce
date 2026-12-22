// "Try with a sample shop": the four sample files every new seller can download, loaded through the normal
// upload path, with every date moved so the newest order is a few days ago. Pure, so it can be tested.
// Fake data only: names, phone-free, made-up tracking numbers.

import { guessMapping, guessStatus, KINDS, normHeader, parseDate, type ImportKind, type ImportOptions, type Mapping } from "./imports.ts";

export type SampleFile = { kind: ImportKind; file: string; options: ImportOptions };

/** Loaded in this order: products and costs first, so orders find their costs; the payout report after orders. */
export const SAMPLE_FILES: SampleFile[] = [
  { kind: "products", file: "sample-products-costs.csv", options: {} },
  { kind: "orders", file: "sample-orders.csv", options: { source: "facebook", defaultPayment: "cod" } },
  { kind: "settlement", file: "sample-courier-remittance.csv", options: { source: "Courier remittance (sample)" } },
  { kind: "ad_spend", file: "sample-meta-ad-spend.csv", options: { platform: "meta" } },
];

/** SKUs in sample-products-costs.csv (a unit test checks they match), so sample products are not counted as the seller's. */
export const SAMPLE_SKUS = ["GS-30", "KS-3", "SB-50", "LT-2", "BS-250"];

/** How many days the newest order sits before today. */
export const SAMPLE_LAG_DAYS = 2;

const DAY = 86_400_000;
const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const toIso = (d: Date) => d.toISOString().slice(0, 10);

/** Days to add so `latest` lands SAMPLE_LAG_DAYS before `today` (both YYYY-MM-DD). */
export function shiftDays(latest: string, today: string) {
  return Math.round((toDate(today).getTime() - toDate(latest).getTime()) / DAY) - SAMPLE_LAG_DAYS;
}

export function addDays(iso: string, days: number) {
  return toIso(new Date(toDate(iso).getTime() + days * DAY));
}

/** Columns holding dates for this kind, as guessed from the headers. */
function dateColumns(kind: ImportKind, headers: string[]) {
  const mapping = guessMapping(kind, headers);
  return KINDS[kind].fields.filter((f) => f.type === "date" && mapping[f.key]).map((f) => headers.indexOf(mapping[f.key]));
}

/** The newest date in the order file, or null. */
export function latestDate(kind: ImportKind, headers: string[], rows: string[][]) {
  let latest: string | null = null;
  for (const i of dateColumns(kind, headers)) {
    for (const r of rows) {
      const d = parseDate(r[i]);
      if (d && (!latest || d > latest)) latest = d;
    }
  }
  return latest;
}

/** Same rows with every date moved by `days`, written as YYYY-MM-DD. Empty cells stay empty. */
export function shiftRows(kind: ImportKind, headers: string[], rows: string[][], days: number) {
  const cols = dateColumns(kind, headers);
  return rows.map((r) => {
    const out = [...r];
    for (const i of cols) {
      const d = parseDate(r[i]);
      if (d) out[i] = addDays(d, days);
    }
    return out;
  });
}

/** Column matching for a sample file: the usual guesses, and each status word read the usual way. */
export function sampleMapping(kind: ImportKind, headers: string[], rows: string[][]): Mapping {
  const fields = guessMapping(kind, headers);
  const statusValues: Mapping["statusValues"] = {};
  const statusField = KINDS[kind].fields.find((f) => f.type === "status");
  const col = statusField ? headers.indexOf(fields[statusField.key] ?? "") : -1;
  if (col >= 0) {
    for (const r of rows) {
      const st = r[col] ? guessStatus(r[col]) : null;
      if (st) statusValues[normHeader(r[col])] = st;
    }
  }
  return { fields, statusValues };
}

/** The product SKUs in the sample products file, so "Remove sample data" removes only those. */
export function sampleSkus(headers: string[], rows: string[][]) {
  const mapping = guessMapping("products", headers);
  const i = headers.indexOf(mapping.sku ?? "");
  return i < 0 ? [] : rows.map((r) => (r[i] ?? "").trim()).filter(Boolean);
}
