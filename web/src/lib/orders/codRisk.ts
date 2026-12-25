// COD Risk Check: flags cash-on-delivery orders that are likely to come back (RTS) before they ship.
// Plain rules on facts from the database (past orders of the same phone, the shop's usual order size).
// No paid AI, no network: safe in client and server code, unit-tested. It only flags and drafts a
// confirmation message; a person decides whether to call or message the buyer.

import { normalizePhone } from "../encode.ts";

export type RiskLevel = "low" | "medium" | "high";

/** What the database says about this buyer and this shop. */
export type BuyerHistory = {
  delivered: number; // past orders of this phone that were delivered
  rts: number; // refused, failed delivery, unclaimed or returned
  open: number; // pending, confirmed or shipped right now
};

export type RiskInput = {
  payment: string; // cod, cop, prepaid, ...
  phone: string;
  address: string;
  city: string;
  province: string;
  collectCentavos: number; // amount the courier collects
  history: BuyerHistory;
  typicalCollectCentavos: number | null; // the shop's usual COD amount (median), null when unknown
};

export type RiskResult = { level: RiskLevel; points: number; reasons: string[] };

const BARANGAY = /\b(brgy|bgy|barangay|purok|sitio|zone|poblacion)\b/i;
const HOUSE_OR_STREET = /\d|\b(st|street|ave|avenue|road|rd|blk|block|lot|phase|subd|village|purok)\b/i;

/** True when payment is collected from the buyer on delivery or pickup. */
export const isCollectOnDelivery = (payment: string) => payment === "cod" || payment === "cop";

/** Scores one order. Only COD and COP orders carry this risk; others are always "low". */
export function scoreCodRisk(input: RiskInput): RiskResult {
  if (!isCollectOnDelivery(input.payment)) return { level: "low", points: 0, reasons: ["Paid before shipping, so there is no COD risk."] };

  let points = 0;
  const reasons: string[] = [];
  const add = (n: number, why: string) => {
    points += n;
    reasons.push(why);
  };
  const { delivered, rts, open } = input.history;

  if (rts >= 2) add(5, `This number refused or returned ${rts} orders before.`);
  else if (rts === 1) add(3, "This number refused or returned an order before.");
  if (delivered >= 2 && rts === 0) add(-2, `Good buyer: ${delivered} past orders were delivered.`);
  else if (delivered === 0 && rts === 0) add(1, "First order from this number.");
  if (open >= 2) add(1, `This number already has ${open} orders on the way or waiting.`);

  if (!/^09\d{9}$/.test(normalizePhone(input.phone))) add(2, "The phone is not a complete PH mobile number (09XXXXXXXXX).");

  const address = input.address.trim();
  if (address.length < 12 || !HOUSE_OR_STREET.test(address)) add(1, "The address has no house number or street.");
  if (address && !BARANGAY.test(address)) add(1, "The address has no barangay.");
  if (!input.city.trim()) add(1, "The city is missing.");

  const amount = input.collectCentavos;
  const typical = input.typicalCollectCentavos;
  if (typical && typical > 0 && amount > typical * 3) add(2, "The amount is more than 3 times your usual COD order.");
  else if (typical && typical > 0 && amount > typical * 2) add(1, "The amount is more than twice your usual COD order.");
  else if (!typical && amount >= 300_000) add(1, "A big COD amount (₱3,000 or more).");

  const level: RiskLevel = points >= 5 ? "high" : points >= 3 ? "medium" : "low";
  return { level, points, reasons };
}

export const RISK_LABEL: Record<RiskLevel, string> = { low: "Low risk", medium: "Medium risk", high: "High risk" };

/** A short Taglish message staff can copy to confirm the order with the buyer before shipping. */
export function confirmMessage(o: { name: string; shop: string; items: string; amount: string; city: string }) {
  const first = o.name.trim().split(/\s+/)[0] || "po";
  const where = o.city.trim() ? ` papuntang ${o.city.trim()}` : "";
  return (
    `Hi ${first}! Si ${o.shop} po ito. Kinukumpirma lang po namin ang order ninyo: ${o.items}, ` +
    `${o.amount} COD${where}. Paki-reply lang po ng YES para mai-ship na namin. Salamat po!`
  );
}

/** The middle value of a list of amounts, or null for an empty list. */
export function median(values: number[]) {
  const v = values.filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
  if (!v.length) return null;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : Math.round((v[mid - 1] + v[mid]) / 2);
}
