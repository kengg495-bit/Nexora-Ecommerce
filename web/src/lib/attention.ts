// "Needs attention" on Home: the few things worth doing today, each with one button.
// Pure, so it can be tested without a database. The page gathers the numbers.

import { formatBps, formatPeso } from "./money.ts";

export type AttentionInput = {
  /** Delivered COD, pickup or marketplace orders not paid out after UNPAID_DAYS. capped = more rows than were read. */
  unpaid: { count: number; centavos: number; capped?: boolean };
  /** Risky COD orders waiting for the buyer to confirm (AI feed). */
  codToConfirm: number;
  /** Orders still not shipped after SHIP_DAYS. */
  lateToShip: number;
  /** Credit-terms money past its due date. */
  overdueCentavos: number;
  /** Products that lost money in the period, worst first. */
  losers: { name: string; profitCentavos: number }[];
  productsMissingCost: number;
  rtsRateBps: number | null;
  /** Finished orders behind the return rate, so a rate from 2 orders does not raise an alarm. */
  finishedOrders: number;
  /** Counted products out of stock or at/below their alert. Optional: missing before the stock SQL is run. */
  stock?: { out: number; low: number };
};

export type AttentionItem = {
  key: string;
  icon: string;
  title: string;
  detail: string;
  cta: string;
  href: string; // relative to the business, e.g. "/orders?status=open"
  primary?: boolean;
};

export const UNPAID_DAYS = 10;
export const SHIP_DAYS = 2;
export const HIGH_RTS_BPS = 2500; // 25% of finished orders came back
const MIN_FINISHED = 10;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The items to show: what to do before shipping, then money (biggest first), then advice. The first gets the main button. */
export function buildAttention(i: AttentionInput): AttentionItem[] {
  // tier 1: do before shipping today; tier 2: money, biggest first; tier 3: advice.
  const out: (AttentionItem & { tier: number; weight: number })[] = [];

  if (i.unpaid.count > 0) {
    out.push({
      key: "unpaid",
      icon: "⏱",
      title: `Not paid out after ${UNPAID_DAYS} days`,
      detail: `${i.unpaid.capped ? "At least " : ""}${formatPeso(i.unpaid.centavos, { whole: true })} · ${i.unpaid.capped ? `${i.unpaid.count}+ delivered orders` : plural(i.unpaid.count, "delivered order", "delivered orders")} the courier or platform still owes`,
      cta: "Get it back",
      href: "/recovery",
      tier: 2,
      weight: i.unpaid.centavos,
    });
  }
  if (i.overdueCentavos > 0) {
    out.push({
      key: "overdue",
      icon: "📅",
      title: "Buyers on credit terms are past due",
      detail: `${formatPeso(i.overdueCentavos, { whole: true })} to collect`,
      cta: "See orders",
      href: "/orders?status=delivered",
      tier: 2,
      weight: i.overdueCentavos,
    });
  }
  if (i.codToConfirm > 0) {
    out.push({
      key: "cod_confirm",
      icon: "☎",
      title: `${plural(i.codToConfirm, "risky COD order", "risky COD orders")} waiting for the buyer`,
      detail: "Send the confirm message before you ship, to avoid a return",
      cta: "Open AI feed",
      href: "/ai",
      tier: 1,
      weight: 2, // cheap to fix, expensive to forget
    });
  }
  if (i.lateToShip > 0) {
    out.push({
      key: "late_ship",
      icon: "📦",
      title: `${plural(i.lateToShip, "order", "orders")} not shipped after ${SHIP_DAYS} days`,
      detail: "Late parcels get refused more often",
      cta: "Open the board",
      href: "/orders/board",
      tier: 1,
      weight: 1,
    });
  }
  const worst = i.losers[0];
  if (worst && worst.profitCentavos < 0) {
    const more = i.losers.length - 1;
    out.push({
      key: "losing",
      icon: "↘",
      title: `${worst.name} is losing money`,
      detail: `${formatPeso(worst.profitCentavos, { whole: true })} this period${more > 0 ? ` · ${plural(more, "more product", "more products")} too` : ""}`,
      cta: "Check price and cost",
      href: "/products",
      tier: 2,
      weight: -worst.profitCentavos,
    });
  }
  if (i.rtsRateBps !== null && i.rtsRateBps >= HIGH_RTS_BPS && i.finishedOrders >= MIN_FINISHED) {
    out.push({
      key: "rts",
      icon: "↩",
      title: `High return rate: ${formatBps(i.rtsRateBps)}`,
      detail: "Confirm COD orders before shipping and check the addresses",
      cta: "See returns",
      href: "/orders?status=rts",
      tier: 3,
      weight: 2,
    });
  }
  if (i.stock && i.stock.out + i.stock.low > 0) {
    const { out: o, low } = i.stock;
    out.push({
      key: "stock",
      icon: "📉",
      title: o > 0 ? `${plural(o, "product is", "products are")} out of stock` : `${plural(low, "product is", "products are")} running low`,
      detail: o > 0 && low > 0 ? `${low} more running low · restock before orders pile up` : "Restock before orders pile up",
      cta: "Open stock",
      href: "/stock?show=low",
      // Out of stock stops shipping, so it comes with the shipping items.
      tier: o > 0 ? 1 : 3,
      weight: o > 0 ? 0 : 3,
    });
  }
  if (i.productsMissingCost > 0) {
    out.push({
      key: "no_cost",
      icon: "?",
      title: `${plural(i.productsMissingCost, "product has", "products have")} no cost yet`,
      detail: "Profit shows higher than it really is until the cost (puhunan) is added",
      cta: "Add the costs",
      href: "/products",
      tier: 3,
      weight: 1,
    });
  }

  return out
    .sort((a, b) => a.tier - b.tier || b.weight - a.weight)
    .map(({ tier: _t, weight: _w, ...item }, n) => {
      void _t;
      void _w;
      return n === 0 ? { ...item, primary: true } : item;
    });
}
