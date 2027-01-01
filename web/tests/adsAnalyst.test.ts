import { test } from "node:test";
import assert from "node:assert/strict";
import { adsSummary, analyse, cleanCampaign, explainAd, judge, type AdRow } from "../src/lib/adsAnalyst.ts";

const P = 100; // centavos in a peso
const row = (o: Partial<AdRow> & { campaign?: string } = {}) => ({
  campaign: "Serum A", spend: 1000 * P, last_spend: "2027-01-01", orders: 20, delivered: 18, returned: 2, waiting: 0,
  done_profit: 3000 * P, waiting_profit: 0, no_cost: 0, ...o,
});
const fine = { untaggedShare: 0, stale: false, spendUntil: null, unnamedSpend: 0 };
const TO = "2027-01-02";

test("the campaign with more orders can be the one to stop", () => {
  // Busy: 60 orders, but 25 came back. 35 x 120 - 25 x 90 = 1,950 earned; minus 5,000 in ads = 3,050 lost.
  const busy = row({ campaign: "Busy", spend: 5000 * P, orders: 60, delivered: 35, returned: 25, done_profit: (35 * 120 - 25 * 90) * P });
  // Small: 20 orders, 1 came back. 19 x 120 - 90 = 2,190 earned; minus 1,000 in ads = 1,190 profit.
  const small = row({ campaign: "Small", orders: 20, delivered: 19, returned: 1, done_profit: (19 * 120 - 90) * P });
  const { list } = analyse([small, busy], false, TO);
  assert.deepEqual(list.map((r) => [r.campaign, r.verdict, r.profit / P]), [["Busy", "stop", -3050], ["Small", "keep", 1190]]);
  assert.match(list[0].why, /lost ₱3,050 after returns/);
  assert.equal(list[0].returnRate, 25 / 60);
  assert.deepEqual(adsSummary(list), { text: "1 to stop: it lost ₱3,050 in this period. 1 to keep.", tone: "warn" });
  assert.equal(explainAd(list[0]), "35 delivered and 25 returned made ₱1,950 after product cost, shipping, fees and returns. Minus ₱5,000 ad spend is −₱3,050.");
});

test("no advice while too few orders are finished or most are still waiting", () => {
  const losing = { spend: 9000 * P, done_profit: 0 };
  assert.equal(judge(row({ ...losing, delivered: 9, returned: 0, orders: 9 }), fine).verdict, "early");
  assert.equal(judge(row({ ...losing, delivered: 10, returned: 0, orders: 10 }), fine).verdict, "stop");
  assert.equal(judge(row({ ...losing, delivered: 10, returned: 2, waiting: 13, orders: 25 }), fine).verdict, "early");
  assert.equal(judge(row({ ...losing, delivered: 10, returned: 2, waiting: 12, orders: 24 }), fine).verdict, "stop");
});

test("waiting orders are counted apart and can turn a stop into a watch", () => {
  const r = judge(row({ spend: 3500 * P, waiting: 10, orders: 30, waiting_profit: 900 * P }), fine);
  assert.equal(r.verdict, "watch");
  assert.equal(r.profit, -500 * P, "waiting money is never in the real profit");
  assert.equal(r.likely, 400 * P);
  assert.match(explainAd(r), /10 orders still waiting are likely worth ₱900, which would make it ₱400/);
  assert.equal(judge(row({ spend: 3500 * P, waiting: 10, orders: 30, waiting_profit: 400 * P }), fine).verdict, "stop");
  assert.equal(judge(row({ spend: 2900 * P, waiting: 10, orders: 30, waiting_profit: -200 * P }), fine).verdict, "watch", "a small profit the waiting orders may take back");
  assert.equal(judge(row({ spend: 3000 * P }), fine).verdict, "watch", "exactly zero");
});

test("many untagged orders block a stop, never a keep", () => {
  const losing = row({ spend: 5000 * P });
  assert.equal(judge(losing, { ...fine, untaggedShare: 0.2, stale: false }).verdict, "stop");
  const r = judge(losing, { ...fine, untaggedShare: 0.35, stale: false });
  assert.equal(r.verdict, "watch");
  assert.match(r.why, /35% of your orders have no tag/);
  assert.equal(judge(row(), { ...fine, untaggedShare: 0.9, stale: false }).verdict, "keep");
});

test("a missing product cost blocks a keep, never a stop", () => {
  assert.equal(judge(row({ no_cost: 1 }), fine).verdict, "watch");
  assert.match(judge(row({ no_cost: 1 }), fine).why, /1 order has a product with no cost yet/);
  assert.equal(judge(row({ no_cost: 5, spend: 5000 * P }), fine).verdict, "stop", "with the cost it would lose even more");
});

test("old orders, spend without orders, and orders without spend are never judged", () => {
  assert.equal(judge(row({ spend: 5000 * P }), { ...fine, untaggedShare: 0, stale: true }).verdict, "early");
  assert.equal(judge(row(), { ...fine, untaggedShare: 0, stale: true }).verdict, "early");
  assert.equal(judge(row({ orders: 0, delivered: 0, returned: 0, done_profit: 0 }), fine).verdict, "no_orders");
  assert.equal(judge(row({ spend: 0 }), fine).verdict, "no_spend");
});

test("orders and spend without a name stay apart", () => {
  const a = analyse([row({ orders: 30 }), { ...row({ orders: 10, spend: 700 * P }), campaign: null }], false, TO);
  assert.equal(a.list.length, 1);
  assert.deepEqual(a.untagged, { orders: 10, share: 0.25 });
  assert.equal(a.unnamedSpend, 700 * P);
  assert.deepEqual(analyse([], false, TO), { list: [], untagged: { orders: 0, share: 0 }, unnamedSpend: 0 });
});

test("the line at the top never says all is well when nothing was judged", () => {
  assert.deepEqual(adsSummary([judge(row({ orders: 0 }), fine)]), { text: "No campaign can be judged yet. 1 with ad spend but no tagged orders.", tone: "warn" });
  assert.deepEqual(adsSummary([judge(row({ delivered: 1, returned: 0, orders: 1 }), fine)]), { text: "No campaign can be judged yet.", tone: "" });
  assert.equal(adsSummary([judge(row(), fine)]).tone, "ok");
  assert.deepEqual(adsSummary([judge(row(), fine), judge(row({ orders: 0 }), fine)]), { text: "1 to keep. 1 with ad spend but no tagged orders.", tone: "warn" });
  assert.equal(adsSummary([judge(row({ no_cost: 1 }), fine)]).tone, "warn");
});

test("campaign names are tidied the same way everywhere", () => {
  assert.equal(cleanCampaign("  Serum \n  December "), "Serum December");
  assert.equal(cleanCampaign(null), "");
  assert.equal(cleanCampaign("x".repeat(300)).length, 200);
});

test("missing ad spend blocks a keep, never a stop", () => {
  // Spend entered until Dec 29, four days before the end of the period.
  const old = analyse([row({ last_spend: "2026-12-29" }), row({ campaign: "Bad", spend: 9000 * P, last_spend: "2026-12-20" })], false, TO).list;
  assert.deepEqual(old.map((r) => [r.campaign, r.verdict]), [["Bad", "stop"], ["Serum A", "watch"]]);
  assert.match(old[1].why, /only entered until Dec 29/);
  assert.equal(analyse([row({ last_spend: "2026-12-30" })], false, TO).list[0].verdict, "keep", "three days is fresh enough");
  const ended = analyse([row({ last_spend: "2026-12-10", spend: 1001 * P }), row({ campaign: "New", last_spend: TO })], false, TO).list;
  assert.deepEqual(ended.map((r) => [r.campaign, r.verdict]), [["Serum A", "keep"], ["New", "keep"]], "an ad that ended is still judged while other spend is fresh");
  assert.match(ended[0].why, /entered until Dec 10: if it still runs, add the latest spend first/);
  assert.doesNotMatch(ended[1].why, /entered until/);
  // This ad shows 2,000 profit. Unnamed spend that could wipe it out holds back the keep.
  const withUnnamed = (pesos: number) => analyse([row(), { ...row({ orders: 0, delivered: 0, returned: 0, done_profit: 0, spend: pesos * P }), campaign: null }], false, TO).list[0];
  assert.equal(withUnnamed(2000).verdict, "watch");
  assert.match(withUnnamed(2000).why, /₱2,000 of ad spend has no campaign name/);
  assert.equal(withUnnamed(1999).verdict, "keep");
  assert.equal(judge(row({ spend: 5000 * P }), { ...fine, unnamedSpend: 9000 * P }).verdict, "stop");
});
