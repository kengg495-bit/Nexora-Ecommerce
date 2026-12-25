// Unit tests for Profit Guard. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { friendlyPrice, guardRows, priceForMargin, priceFromResults, shopCosts, type GuardProductIn, type ShopCosts } from "../src/lib/profit/profitGuard.ts";

const shop: ShopCosts = { shippingPerOrderCentavos: 8000, feeBps: 200, shopRtsBps: 2000, rtsFeeBps: 10000 };
const product = (over: Partial<GuardProductIn> = {}): GuardProductIn => ({
  product_id: "p1", product_name: "Glow Serum", orders_count: 10, units_delivered: 8, rts_orders: 2,
  revenue_centavos: 8 * 29900, profit_centavos: 20000, missing_cost: false, price_centavos: 29900, cost_centavos: 10000,
  ...over,
});

test("break-even price with no returns covers cost, shipping and fees", () => {
  // (100 + 80) / 0.98
  assert.equal(priceForMargin(10000, { ...shop, shopRtsBps: 0 }, 0, 0), 18368);
});

test("returns raise the break-even price by the shipping lost on them", () => {
  // r = 20%: (100 + 80 + 0.25 * 160) / 0.98 = 224.49
  const p = priceForMargin(10000, shop, 2000, 0)!;
  assert.equal(p, 22449);
  // check by hand: profit per order at that price is zero
  const r = 0.2;
  const profit = (1 - r) * (p - p * 0.02 - 10000 - 8000) - r * 16000;
  assert.ok(Math.abs(profit) < 1);
});

test("a 30% margin price leaves 30% of delivered sales", () => {
  const p = priceForMargin(10000, shop, 2000, 3000)!;
  const r = 0.2;
  const profit = (1 - r) * (p - p * 0.02 - 10000 - 8000) - r * 16000;
  assert.ok(Math.abs(profit - 0.3 * p * (1 - r)) < 1);
});

test("no price works when fees and margin take everything or almost all parcels return", () => {
  assert.equal(priceForMargin(10000, { ...shop, feeBps: 7500 }, 0, 3000), null);
  assert.equal(priceForMargin(10000, shop, 9600, 3000), null);
});

test("friendly prices end in 9", () => {
  assert.equal(friendlyPrice(28701), 28900);
  assert.equal(friendlyPrice(29000), 29900);
  assert.equal(friendlyPrice(28900), 28900);
  assert.equal(friendlyPrice(28801), 28900);
});

test("a losing product comes first, with its loss per order", () => {
  const rows = guardRows([product(), product({ product_id: "p2", product_name: "Sunblock", profit_centavos: -5000, orders_count: 5 })], shop);
  assert.equal(rows[0].name, "Sunblock");
  assert.equal(rows[0].status, "losing");
  assert.equal(rows[0].perOrderCentavos, -1000);
  assert.ok(rows[0].suggestedCentavos! > rows[0].breakEvenCentavos!);
});

test("thin and ok follow the target margin", () => {
  // margin now = 20000 / 239200 = 8.4%
  assert.equal(guardRows([product()], shop, 3000)[0].status, "thin");
  assert.equal(guardRows([product()], shop, 500)[0].status, "ok");
});

test("no cost means no suggestion", () => {
  const [r] = guardRows([product({ missing_cost: true, cost_centavos: 0 })], shop);
  assert.equal(r.status, "no_cost");
  assert.equal(r.suggestedCentavos, null);
});

test("few finished orders use the shop return rate", () => {
  const [few] = guardRows([product({ units_delivered: 2, rts_orders: 1 })], shop);
  assert.equal(few.rtsIsShop, true);
  assert.equal(few.rtsBps, 2000);
  const [many] = guardRows([product({ units_delivered: 6, rts_orders: 4 })], shop);
  assert.equal(many.rtsIsShop, false);
  assert.equal(many.rtsBps, 4000);
});

test("shop costs come from the delivered orders", () => {
  const s = shopCosts({ delivered_revenue_centavos: 1_000_000, delivered_shipping_centavos: 400_000, delivered_fees_centavos: 20_000 },
    { delivered_count: 50, rts_rate_bps: 1500 }, 10000, 200);
  assert.deepEqual(s, { shippingPerOrderCentavos: 8000, feeBps: 200, shopRtsBps: 1500, rtsFeeBps: 10000 });
  const empty = shopCosts({ delivered_revenue_centavos: 0, delivered_shipping_centavos: 0, delivered_fees_centavos: 0 },
    { delivered_count: 0, rts_rate_bps: null }, 10000, 250);
  assert.equal(empty.feeBps, 250);
  assert.equal(empty.shippingPerOrderCentavos, 0);
});

test("price from results agrees with the margin shown (several units per order, shared shipping)", () => {
  // 40 units at ₱249 average, ₱5,727 profit: margin 57.5% — already above 30%, so no raise needed
  const [r] = guardRows([product({ units_delivered: 40, rts_orders: 4, revenue_centavos: 40 * 24900, profit_centavos: 572700 })], shop, 3000);
  assert.equal(r.status, "ok");
  assert.equal(r.priceBasis, "results");
  assert.ok(r.breakEvenCentavos! < 24900);
  assert.equal(r.keep, true);
  assert.equal(r.suggestedCentavos, null);
});

test("price from results: plugging the price back in gives the target margin", () => {
  const p = priceFromResults(20000, 10, -5000, 200, 3000)!;
  const profit = -5000 + (p - 20000) * 10 * 0.98;
  assert.ok(Math.abs(profit - 0.3 * 10 * p) < 10);
  assert.equal(priceFromResults(20000, 0, 0, 200, 3000), null);
});

test("no delivered sales yet: estimate from cost", () => {
  const [r] = guardRows([product({ units_delivered: 0, revenue_centavos: 0, profit_centavos: -3000 })], shop);
  assert.equal(r.priceBasis, "estimate");
  assert.equal(r.breakEvenCentavos, priceForMargin(10000, shop, 2000, 0));
});

test("on target never suggests a cut: keep today's price", () => {
  // Lip Tint on live: ₱299, 76.7% margin
  const [r] = guardRows([product({ price_centavos: 29900, cost_centavos: 6000, units_delivered: 20, rts_orders: 1, revenue_centavos: 20 * 29900, profit_centavos: 458700 })], shop, 3000);
  assert.equal(r.status, "ok");
  assert.equal(r.keep, true);
  assert.equal(r.suggestedCentavos, null);
});

test("break-even and suggested price never fall below cost plus fees", () => {
  // Results look very good, but cost is ₱100: break-even at least 100 / 0.98, 30% price at least 100 / 0.68
  const [r] = guardRows([product({ cost_centavos: 10000, units_delivered: 10, rts_orders: 0, revenue_centavos: 10 * 12000, profit_centavos: 90000, price_centavos: 12000 })], shop, 3000);
  assert.ok(r.breakEvenCentavos! >= Math.ceil(10000 / 0.98));
  assert.equal(r.keep, false);
  assert.ok(r.suggestedCentavos! >= Math.ceil(10000 / 0.68));
});
