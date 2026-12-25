// Profit Guard: which products lose money, and the price that would keep a target margin.
// Plain math from the shop's own numbers, no AI. Every number it shows can be checked by hand.

export const DEFAULT_MARGIN_BPS = 3000; // 30% of delivered sales
export const MARGIN_CHOICES = [1000, 2000, 3000, 4000, 5000];
/** Below this many finished orders a product's own return rate is too noisy; use the shop's. */
export const MIN_FINISHED_FOR_OWN_RTS = 5;

export type ShopCosts = {
  /** Shipping + packaging the seller pays per delivered order. */
  shippingPerOrderCentavos: number;
  /** COD / payment / marketplace fees as a share of delivered sales (bps). */
  feeBps: number;
  /** Shop return rate (bps), used when a product has too few finished orders. */
  shopRtsBps: number;
  /** Return shipping as a share of forward shipping (bps). */
  rtsFeeBps: number;
};

export type GuardProductIn = {
  product_id: string | null;
  product_name: string;
  orders_count: number;
  units_delivered: number;
  rts_orders: number;
  revenue_centavos: number;
  profit_centavos: number;
  missing_cost: boolean;
  /** From the products list; null when the line has no product. */
  price_centavos: number | null;
  cost_centavos: number | null;
};

export type GuardStatus = "losing" | "thin" | "ok" | "no_cost";

export type GuardRow = {
  id: string | null;
  name: string;
  orders: number;
  status: GuardStatus;
  profitCentavos: number;
  /** Profit (or loss) per order in the period. */
  perOrderCentavos: number;
  /** "results": from the product's own sales in the period; "estimate": from its cost and the shop's averages. */
  priceBasis: "results" | "estimate";
  /** Profit as a share of delivered sales, or null with no delivered sales. */
  marginBps: number | null;
  rtsBps: number;
  rtsIsShop: boolean;
  priceCentavos: number | null;
  breakEvenCentavos: number | null;
  /** Price for the target margin; null when there is none, or when today's price already reaches it (keep). */
  suggestedCentavos: number | null;
  /** Today's price already reaches the target margin: say "keep", never suggest a cut. */
  keep: boolean;
};

const clampBps = (v: number) => Math.min(10000, Math.max(0, Math.round(v)));

/**
 * Lowest selling price (per order of one unit) that leaves `marginBps` of delivered sales as profit.
 * Expected profit per order at price P, with return rate r:
 *   (1 - r) * (P - fee*P - cost - shipping)  -  r * (shipping + return shipping)
 * Set equal to margin * P * (1 - r) and solve for P:
 *   P = (cost + shipping + r/(1-r) * (shipping + return shipping)) / (1 - fee - margin)
 * Returns null when no price can do it (fees + margin take everything, or almost every parcel comes back).
 */
export function priceForMargin(costCentavos: number, shop: ShopCosts, rtsBps: number, marginBps: number) {
  const r = clampBps(rtsBps) / 10000;
  const fee = clampBps(shop.feeBps) / 10000;
  const m = marginBps / 10000;
  if (r >= 0.95 || 1 - fee - m <= 0.01) return null;
  const ship = Math.max(0, shop.shippingPerOrderCentavos);
  const back = Math.round((ship * shop.rtsFeeBps) / 10000);
  const p = (Math.max(0, costCentavos) + ship + (r / (1 - r)) * (ship + back)) / (1 - fee - m);
  return Math.ceil(p);
}

/**
 * Price for a margin from what the product really did in the period, so it always agrees with the margin shown.
 * Raising the price by d on the same delivered units adds d * units * (1 - fee) to profit (returns and costs do not change):
 *   profit + (P - P0) * units * (1 - fee) = margin * units * P
 *   P = (P0 * (1 - fee) - profit / units) / (1 - fee - margin)
 * P0 is the average delivered price. This handles several units per order and shared shipping. Null when no price can do it.
 */
export function priceFromResults(avgPriceCentavos: number, unitsDelivered: number, profitCentavos: number, feeBps: number, marginBps: number) {
  const fee = clampBps(feeBps) / 10000;
  const m = marginBps / 10000;
  if (unitsDelivered <= 0 || 1 - fee - m <= 0.01) return null;
  const p = (avgPriceCentavos * (1 - fee) - profitCentavos / unitsDelivered) / (1 - fee - m);
  return p > 0 ? Math.ceil(p) : null;
}

/** Round a price up to the next whole peso ending in 9 (₱287 → ₱289, ₱290 → ₱299). */
export function friendlyPrice(centavos: number) {
  const pesos = Math.ceil(centavos / 100);
  const up = pesos % 10 === 9 ? pesos : pesos + ((9 - (pesos % 10) + 10) % 10);
  return up * 100;
}

export function guardRows(products: GuardProductIn[], shop: ShopCosts, marginBps = DEFAULT_MARGIN_BPS): GuardRow[] {
  const rows = products.map((p): GuardRow => {
    const profit = Number(p.profit_centavos) || 0;
    const orders = Number(p.orders_count) || 0;
    const revenue = Number(p.revenue_centavos) || 0;
    const rts = Number(p.rts_orders) || 0;
    const finished = rts + (Number(p.units_delivered) || 0);
    const rtsIsShop = finished < MIN_FINISHED_FOR_OWN_RTS;
    const rtsBps = rtsIsShop ? clampBps(shop.shopRtsBps) : clampBps((rts * 10000) / finished);
    const marginNow = revenue > 0 ? Math.round((profit * 10000) / revenue) : null;
    const cost = p.cost_centavos === null ? null : Number(p.cost_centavos);
    const hasCost = !p.missing_cost && cost !== null && cost > 0;

    let status: GuardStatus;
    if (!hasCost) status = "no_cost";
    else if (profit < 0) status = "losing";
    else if (marginNow === null || marginNow < marginBps) status = "thin";
    else status = "ok";

    // With delivered sales, price from the product's real results; without, estimate from its cost.
    const units = Number(p.units_delivered) || 0;
    const fromResults = units > 0 && revenue > 0;
    const avgPrice = fromResults ? revenue / units : 0;
    const price = (m: number) => !hasCost ? null
      : fromResults ? priceFromResults(avgPrice, units, profit, shop.feeBps, m)
      : priceForMargin(cost, shop, rtsBps, m);
    // Never below the cost plus fees: the period's results can look better than they are
    // (orders still on the way count at their expected profit), and no price under cost is safe.
    const fee = clampBps(shop.feeBps) / 10000;
    const floor = (mBps: number) => {
      const left = 1 - fee - mBps / 10000;
      return hasCost && left > 0.01 ? Math.ceil(cost / left) : 0;
    };
    const atLeast = (v: number | null, mBps: number) => (v === null ? null : Math.max(v, floor(mBps)));
    const breakEven = atLeast(price(0), 0);
    const target = atLeast(price(marginBps), marginBps);
    const priceNow = p.price_centavos === null ? null : Number(p.price_centavos);
    const keep = status === "ok" && target !== null && priceNow !== null && friendlyPrice(target) <= priceNow;
    return {
      id: p.product_id,
      name: p.product_name,
      orders,
      status,
      profitCentavos: profit,
      perOrderCentavos: orders > 0 ? Math.round(profit / orders) : 0,
      priceBasis: fromResults ? "results" : "estimate",
      marginBps: marginNow,
      rtsBps,
      rtsIsShop,
      priceCentavos: p.price_centavos === null ? null : Number(p.price_centavos),
      breakEvenCentavos: breakEven,
      suggestedCentavos: target === null || keep ? null : friendlyPrice(target),
      keep,
    };
  });
  const rank: Record<GuardStatus, number> = { losing: 0, thin: 1, no_cost: 2, ok: 3 };
  return rows.sort((a, b) => rank[a.status] - rank[b.status] || a.profitCentavos - b.profitCentavos);
}

/** Shop-wide costs from the Home breakdown and summary for the same period. */
export function shopCosts(b: {
  delivered_revenue_centavos: number; delivered_shipping_centavos: number; delivered_fees_centavos: number;
}, s: { delivered_count: number; rts_rate_bps: number | null }, rtsFeeBps: number, fallbackFeeBps: number): ShopCosts {
  const delivered = Number(s.delivered_count) || 0;
  const revenue = Number(b.delivered_revenue_centavos) || 0;
  return {
    shippingPerOrderCentavos: delivered > 0 ? Math.round(Number(b.delivered_shipping_centavos) / delivered) : 0,
    feeBps: revenue > 0 ? clampBps((Number(b.delivered_fees_centavos) * 10000) / revenue) : clampBps(fallbackFeeBps),
    shopRtsBps: s.rts_rate_bps === null ? 0 : clampBps(Number(s.rts_rate_bps)),
    rtsFeeBps: Number(rtsFeeBps) || 0,
  };
}
