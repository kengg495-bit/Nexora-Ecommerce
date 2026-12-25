// Cash flow calendar: the next 30 days of money coming in (payouts from couriers and platforms)
// and going out (ads at the recent pace, bills that repeat monthly). Plain rules, no AI.
// Every date is a Manila calendar day as "YYYY-MM-DD".

export const HORIZON_DAYS = 30;
/** Days from delivery until the money is paid out to the seller. */
export const PAYOUT_DAYS = { courier: 5, shopee: 7, tiktok: 8, lazada: 7, platform: 7 } as const;
export const SHIP_WITHIN_DAYS = 2;
export const TRANSIT_DAYS = 3;
export const AD_PACE_DAYS = 14;
export const CREDIT_TERMS_DAYS = 30;

export type CashOrder = {
  status: string;
  payment_method: string;
  collected_by: string;
  channel: string;
  order_date: string;
  shipped_on: string | null;
  delivered_on: string | null;
  payment_due_date: string | null;
  settlement_status: string;
  collect_amount_centavos: number;
  collection_fee_centavos: number;
  platform_fee_centavos: number;
};

export type CashDay = { date: string; inCentavos: number; outCentavos: number; balanceCentavos: number };

export type CashFlow = {
  days: CashDay[];
  totalIn: number;
  totalOut: number;
  /** Payouts already past their usual date: not counted in the calendar. */
  late: { count: number; centavos: number };
  lowest: { date: string; balanceCentavos: number };
  /** True when the balance goes below zero (from the cash on hand, or from zero when none was given). */
  dip: boolean;
  adPerDay: number;
  startCentavos: number;
  hasCash: boolean;
};

const DAY = 86_400_000;
export const addDays = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const maxYmd = (a: string, b: string) => (a > b ? a : b);

/** Same day next month, kept inside the month (Jan 31 -> Feb 28). */
export function nextMonth(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(d, last))).toISOString().slice(0, 10);
}

function payoutLag(o: CashOrder) {
  if (o.collected_by === "courier") return PAYOUT_DAYS.courier;
  if (o.channel === "shopee" || o.channel === "tiktok" || o.channel === "lazada") return PAYOUT_DAYS[o.channel];
  return PAYOUT_DAYS.platform;
}

/** What the courier or platform pays out: the amount collected minus its fees (same rule as Money recovery). */
export function payoutAmount(o: CashOrder) {
  const fee = Number(o.collection_fee_centavos) || 0;
  const platform = o.collected_by === "platform" ? Number(o.platform_fee_centavos) || 0 : 0;
  return Math.max(0, (Number(o.collect_amount_centavos) || 0) - fee - platform);
}

/** When and how much one order should pay out, or null when no money is still to come. */
export function expectedPayout(o: CashOrder, today: string, deliveryRateBps: number):
  { date: string; centavos: number; late: boolean } | null {
  const pending = o.settlement_status === "pending" || o.settlement_status === "disputed";
  if (!pending) return null;

  if (o.payment_method === "credit_terms") {
    if (o.status !== "delivered") return null;
    const due = o.payment_due_date ?? addDays(o.delivered_on ?? o.order_date, CREDIT_TERMS_DAYS);
    const amount = Number(o.collect_amount_centavos) || 0;
    return amount > 0 ? { date: due, centavos: amount, late: due < today } : null;
  }
  if (o.collected_by !== "courier" && o.collected_by !== "platform") return null;
  const amount = payoutAmount(o);
  if (amount <= 0) return null;
  const lag = payoutLag(o);

  if (o.status === "delivered") {
    const date = addDays(o.delivered_on ?? addDays(o.order_date, SHIP_WITHIN_DAYS + TRANSIT_DAYS), lag);
    return { date, centavos: amount, late: date < today };
  }
  // Still on the way or not shipped yet: counted at the expected delivery rate.
  const rated = Math.round((amount * deliveryRateBps) / 10000);
  if (o.status === "shipped") {
    const arrives = maxYmd(addDays(o.shipped_on ?? o.order_date, TRANSIT_DAYS), addDays(today, 1));
    return { date: addDays(arrives, lag), centavos: rated, late: false };
  }
  if (o.status === "pending" || o.status === "confirmed") {
    const ships = maxYmd(addDays(o.order_date, SHIP_WITHIN_DAYS), today);
    return { date: addDays(ships, TRANSIT_DAYS + lag), centavos: rated, late: false };
  }
  return null;
}

export function buildCashFlow(input: {
  today: string;
  orders: CashOrder[];
  deliveryRateBps: number;
  /** Ad spend rows from the last AD_PACE_DAYS days. */
  adSpend: { spend_date: string; amount_centavos: number }[];
  /** Expenses from the last 30 days; each is assumed to repeat on the same day next month. */
  expenses: { expense_date: string; amount_centavos: number }[];
  cashOnHandCentavos: number | null;
}): CashFlow {
  const { today } = input;
  const end = addDays(today, HORIZON_DAYS - 1);
  const ins = new Map<string, number>();
  const outs = new Map<string, number>();
  const add = (m: Map<string, number>, d: string, v: number) => m.set(d, (m.get(d) ?? 0) + v);

  const late = { count: 0, centavos: 0 };
  for (const o of input.orders) {
    const p = expectedPayout(o, today, input.deliveryRateBps);
    if (!p) continue;
    if (p.late) { late.count++; late.centavos += p.centavos; continue; }
    if (p.date >= today && p.date <= end) add(ins, p.date, p.centavos);
  }

  const adTotal = input.adSpend.reduce((t, r) => t + Math.max(0, Number(r.amount_centavos) || 0), 0);
  const adPerDay = Math.round(adTotal / AD_PACE_DAYS);
  for (const e of input.expenses) {
    const d = nextMonth(e.expense_date);
    if (d >= today && d <= end) add(outs, d, Math.max(0, Number(e.amount_centavos) || 0));
  }

  const hasCash = input.cashOnHandCentavos !== null;
  const start = input.cashOnHandCentavos ?? 0;
  let balance = start;
  const days: CashDay[] = [];
  for (let i = 0; i < HORIZON_DAYS; i++) {
    const date = addDays(today, i);
    const inC = ins.get(date) ?? 0;
    const outC = (outs.get(date) ?? 0) + adPerDay;
    balance += inC - outC;
    days.push({ date, inCentavos: inC, outCentavos: outC, balanceCentavos: balance });
  }
  const lowest = days.reduce((lo, d) => (d.balanceCentavos < lo.balanceCentavos ? { date: d.date, balanceCentavos: d.balanceCentavos } : lo),
    { date: today, balanceCentavos: start });
  return {
    days,
    totalIn: days.reduce((t, d) => t + d.inCentavos, 0),
    totalOut: days.reduce((t, d) => t + d.outCentavos, 0),
    late,
    lowest,
    dip: lowest.balanceCentavos < 0,
    adPerDay,
    startCentavos: start,
    hasCash,
  };
}

/** Group the days into weeks of 7 (the last one may be shorter). */
export function weeks(days: CashDay[]) {
  const out: { from: string; to: string; inCentavos: number; outCentavos: number; endBalance: number }[] = [];
  for (let i = 0; i < days.length; i += 7) {
    const w = days.slice(i, i + 7);
    out.push({
      from: w[0].date, to: w[w.length - 1].date,
      inCentavos: w.reduce((t, d) => t + d.inCentavos, 0),
      outCentavos: w.reduce((t, d) => t + d.outCentavos, 0),
      endBalance: w[w.length - 1].balanceCentavos,
    });
  }
  return out;
}

/** "25000" or "₱25,000.50" -> centavos; null when empty or not a number. */
export function parseCash(v: unknown) {
  const s = String(v ?? "").trim().replace(/[₱,\s]/g, "");
  if (!/^-?\d+(\.\d{1,2})?$/.test(s)) return null;
  const neg = s.startsWith("-");
  const [w, f = ""] = s.replace("-", "").split(".");
  const c = Number(w) * 100 + Number((f + "00").slice(0, 2));
  return c > 100_000_000_00 ? null : neg ? -c : c;
}
