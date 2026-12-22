// Profit Leak Audit: one screen that answers "where is my money leaking?". Pure, so it can be tested.
// The numbers come from the same SQL as Home (profit_breakdown, profit_summary, profit_by_product) and
// Money recovery (recovery_cases). Nothing here is new math: it ranks what Verity already knows.

import { formatBps, formatPeso } from "./money.ts";

export type AuditInput = {
  salesCentavos: number; // delivered sales
  feesCentavos: number; // COD and marketplace fees on delivered orders (positive)
  adSpendCentavos: number;
  deliveredProfitCentavos: number; // profit from delivered orders, before ads and expenses
  estimatedProfitCentavos: number;
  hasPayoutReport: boolean; // at least one courier or platform payout report uploaded
  rtsLossCentavos: number; // money lost on returned parcels; may come in negative from SQL
  rtsCount: number;
  finishedOrders: number; // delivered + returned
  rtsRateBps: number | null;
  owedCentavos: number; // delivered, not paid out yet
  productsMissingCost: number;
  losers: { name: string; profitCentavos: number }[]; // profit per product from delivered orders only (returns are their own leak)
  toClaim: { count: number; centavos: number }; // Money recovery cases with no claim yet
};

export type Leak = {
  key: "losing" | "returns" | "claims" | "ads";
  title: string;
  centavos: number; // always positive: money lost or waiting
  detail: string;
  cta: string;
  href: string; // relative to the business
  sure: "verified" | "estimated";
};

export type Audit = {
  empty: boolean;
  foundCentavos: number;
  leaks: Leak[];
  facts: { label: string; value: string; help: string }[];
  warnings: string[];
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "—");

/** Ranks the leaks (biggest first) and adds the plain facts and the warnings about the numbers. */
export function buildAudit(i: AuditInput): Audit {
  const leaks: Leak[] = [];

  const losing = i.losers.filter((p) => p.profitCentavos < 0).sort((a, b) => a.profitCentavos - b.profitCentavos);
  const losingTotal = losing.reduce((t, p) => t - p.profitCentavos, 0);
  if (losingTotal > 0) {
    const worst = losing[0];
    leaks.push({
      key: "losing",
      title: `${plural(losing.length, "product loses", "products lose")} money on every sale`,
      centavos: losingTotal,
      detail: `Worst: ${worst.name} (${formatPeso(worst.profitCentavos, { whole: true })}). A small price change or a cheaper supplier fixes most of it.`,
      cta: "See the price that fixes it",
      href: "/profit-guard",
      sure: "estimated",
    });
  }

  const rtsLoss = Math.abs(Number(i.rtsLossCentavos));
  if (rtsLoss > 0 && i.rtsCount > 0) {
    leaks.push({
      key: "returns",
      title: `Returned parcels (RTS) cost you ${formatPeso(rtsLoss, { whole: true })}`,
      centavos: rtsLoss,
      detail: `${plural(i.rtsCount, "parcel", "parcels")} came back${i.rtsRateBps !== null ? ` (${formatBps(i.rtsRateBps)} of finished orders)` : ""}. Confirming COD orders before shipping cuts this.`,
      cta: "See the returns",
      href: "/orders?status=rts",
      sure: "estimated",
    });
  }

  if (i.toClaim.centavos > 0) {
    leaks.push({
      key: "claims",
      title: `${formatPeso(i.toClaim.centavos, { whole: true })} you can claim from couriers and platforms`,
      centavos: i.toClaim.centavos,
      detail: `${plural(i.toClaim.count, "case", "cases")} from your reports: unpaid, underpaid, lost or damaged returns, or fees charged wrong. Verity writes the claim message.`,
      cta: "Claim it",
      href: "/recovery",
      sure: "verified",
    });
  }

  // Ads only count as a leak when they cost more than the delivered orders earned. Losing products are
  // already a leak above, so they are taken out here to avoid counting the same pesos twice.
  const adGap = i.adSpendCentavos - Math.max(0, i.deliveredProfitCentavos + losingTotal);
  if (i.adSpendCentavos > 0 && adGap > 0) {
    leaks.push({
      key: "ads",
      title: `Ads cost ${formatPeso(adGap, { whole: true })} more than your orders earned`,
      centavos: adGap,
      detail: `You spent ${formatPeso(i.adSpendCentavos, { whole: true })} on ads; delivered orders made ${formatPeso(i.deliveredProfitCentavos, { whole: true })} before ads.`,
      cta: "Check ad spend",
      href: "/costs",
      sure: "estimated",
    });
  }

  leaks.sort((a, b) => b.centavos - a.centavos);
  const foundCentavos = leaks.reduce((t, l) => t + l.centavos, 0);

  const facts = [
    { label: "Delivered sales", value: formatPeso(i.salesCentavos, { whole: true }), help: "Orders that reached the buyer." },
    {
      label: "You kept",
      value: formatPeso(i.estimatedProfitCentavos, { whole: true }),
      help: `${pct(i.estimatedProfitCentavos, i.salesCentavos)} of sales, after goods, shipping, fees, returns, ads and expenses (estimated).`,
    },
    {
      label: "Fees took",
      value: pct(i.feesCentavos, i.salesCentavos),
      help: `${formatPeso(i.feesCentavos, { whole: true })} in COD and marketplace fees on delivered orders.`,
    },
    {
      label: "Still owed to you",
      value: formatPeso(i.owedCentavos, { whole: true }),
      help: "Delivered orders the courier or platform has not paid out yet.",
    },
  ];

  const warnings: string[] = [];
  if (i.productsMissingCost > 0) {
    warnings.push(`${plural(i.productsMissingCost, "product has", "products have")} no cost (puhunan) yet, so profit shows higher than it really is.`);
  }
  if (!i.hasPayoutReport && i.finishedOrders > 0) {
    warnings.push("No courier or platform payout report yet, so every number here is an estimate. Upload one to verify it.");
  }

  return { empty: i.finishedOrders === 0 && i.salesCentavos === 0 && leaks.length === 0, foundCentavos, leaks, facts, warnings };
}
