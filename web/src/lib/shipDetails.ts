// Shipping details: what Verity asks the shop once, so every courier booking already has its answers. Pure, so it can be tested.

import { JT_CATEGORIES, oneLine, senderProblem, type JtSender } from "./jtBooking.ts";

export type ShipDetails = { sender: JtSender; weightGrams: number; category: string };

/** The columns on businesses that hold them. */
export const SHIP_COLS = "ship_from, parcel_weight_grams, parcel_category";
export type ShipRow = { ship_from: unknown; parcel_weight_grams: number | null; parcel_category: string | null };

const MAX_GRAMS = 100_000;

/** "0.5" (kilos) -> 500 grams; null when it is not a weight a courier takes. */
export function kilosToGrams(v: string): number | null {
  const s = v.trim().replace(/\s*kg$/i, "");
  const grams = /^\d*\.?\d+$/.test(s) ? Math.round(Number(s) * 1000) : 0;
  return grams > 0 && grams <= MAX_GRAMS ? grams : null;
}

/** What the owner typed, cleaned, or what to fix. */
export function parseShipDetails(get: (key: string) => string): ShipDetails | string {
  const sender: JtSender = {
    name: oneLine(get("ship_name")).slice(0, 100), phone: oneLine(get("ship_phone")).slice(0, 20), street: oneLine(get("ship_street")).slice(0, 200),
    city: oneLine(get("ship_city")).slice(0, 80), province: oneLine(get("ship_province")).slice(0, 80),
  };
  const problem = senderProblem(sender);
  if (problem) return problem;
  const weightGrams = kilosToGrams(get("ship_weight"));
  if (!weightGrams) return "Type the usual weight in kilos, like 0.5.";
  const category = get("ship_category");
  if (!(JT_CATEGORIES as readonly string[]).includes(category)) return "Pick what you usually send.";
  return { sender, weightGrams, category };
}

/** The saved details, or null when the shop has not been asked yet (or something in them no longer works). */
export function readShipDetails(row: ShipRow | null): ShipDetails | null {
  const from = row?.ship_from as Record<string, unknown> | null | undefined;
  if (!row || !from || typeof from !== "object" || !row.parcel_weight_grams) return null;
  const text = (k: string) => (typeof from[k] === "string" ? from[k] : "");
  const sender: JtSender = { name: text("name"), phone: text("phone"), street: text("street"), city: text("city"), province: text("province") };
  return senderProblem(sender) ? null : { sender, weightGrams: row.parcel_weight_grams, category: row.parcel_category ?? "PARCEL" };
}

// A liter needs its number right beside it: "Shirt 2 L" is a size. "5G" is a phone, so grams start at two digits.
const SIZE = /(?:^|[^\d.])(\d+(?:\.\d+)?)(?:\s*(kg|kgs|kilos?|lbs?|ml)|(l)|(?<=\d\d)\s*(g|grams?))\b/gi;
const UNIT: Record<string, number> = { k: 1000, l: 1000, lb: 454, ml: 1, g: 1 };

/** Grams written in a product name, like "Rice 5kg", "Scrub 250 g" or "Soap 3x250g". null when there are none, "unclear" when it cannot be sure. */
export function gramsInName(name: string): number | "unclear" | null {
  const text = name.replace(/(\d),(?=\d{3}(?!\d))/g, "$1");
  const sizes = [...text.matchAll(SIZE)];
  if (sizes.length === 0) return null;
  const count = [...text.matchAll(/(\d+)\s*[x×]\s*(?=\d)|[x×]\s*(\d+)(?![\d.]*\s*(?:k?g|ml|l|kilo|lb))/gi)];
  const pack = /\b(packs?|pcs?|pieces?|sets?|box(es)?|dozen|bundle|sachets?|buy|free)\b|\+/i.test(text);
  if (sizes.length > 1 || count.length > 1 || pack) return "unclear";
  const unit = (sizes[0][2] ?? sizes[0][3] ?? sizes[0][4]).toLowerCase();
  const each = Number(sizes[0][1]) * (UNIT[unit] ?? UNIT[unit.slice(0, 2)] ?? UNIT[unit[0]]);
  const grams = Math.round(each * Number(count[0]?.[1] ?? count[0]?.[2] ?? 1));
  return grams > 0 && grams <= MAX_GRAMS ? grams : "unclear";
}

/**
 * The weight of one order. When every product has a saved weight, that is the answer. If not, the usual parcel, or
 * more when the sizes in the names already weigh more than that. `ask` names the product Verity will not guess for:
 * several pieces, or a size it cannot read. Too light a guess would make the courier charge more later.
 */
export function parcelGrams(items: { product_name: string; quantity: number; weight: number | null }[], usual: number) {
  const pieces = items.reduce((n, i) => n + Number(i.quantity), 0);
  let sum = 0, exact = items.length > 0, ask = "";
  for (const i of items) {
    const named = i.weight ? null : gramsInName(i.product_name);
    if (!i.weight) exact = false;
    if (!i.weight && (named === "unclear" || (named === null && pieces > 1))) ask ||= i.product_name;
    sum += Number(i.quantity) * (i.weight ?? (typeof named === "number" ? named : 0));
  }
  return { grams: exact ? sum : Math.max(sum, usual), exact, ask };
}
