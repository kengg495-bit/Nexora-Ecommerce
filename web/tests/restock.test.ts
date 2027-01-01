// Unit tests for the Restock Forecast. The expected numbers were worked out by hand. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { daysSince, explain, forecast, forecastAll, formatRate, parseDays, restockSummary, type RestockRow } from "../src/lib/restock.ts";

const today = "2027-01-02";
// 66 ordered, 6 came back: 60 in 30 days = 2 a day. 50 on hand, 10 promised = 40 = 20 days. Runs out Jan 22.
const gel: RestockRow = { product_id: "g", name: "Test Gel", sku: null, on_hand: 50, reserved: 10, sold: 66, back: 6, days: 30, supplier_days: 15, keep_days: 30 };
const pick = (r: Partial<RestockRow>) => {
  const { state, daysLeft, runsOut, orderBy, quantity } = forecast({ ...gel, ...r }, today);
  return { state, daysLeft, runsOut, orderBy, quantity };
};

test("worked out by hand: 2 a day, 20 days left, order by Jan 7, 60 pieces", () => {
  // Order by: Jan 22 - 15 days = Jan 7, which is 5 days away. Needed: 2 x (5 + 15 + 30) = 100, minus 40 = 60.
  assert.deepEqual(pick({}), { state: "soon", daysLeft: 20, runsOut: "2027-01-22", orderBy: "2027-01-07", quantity: 60 });
  assert.equal(forecast(gel, today).perDay, 2);
});

test("worked out by hand: a slow supplier means order now", () => {
  // 20 days left, supplier takes 25: already late. 2 x 55 = 110, minus 40 = 70.
  assert.deepEqual(pick({ supplier_days: 25 }), { state: "now", daysLeft: 20, runsOut: "2027-01-22", orderBy: today, quantity: 70 });
  assert.equal(pick({ supplier_days: 20 }).state, "now", "the last day to order is today");
});

test("worked out by hand: uneven numbers round to the safe side", () => {
  // 23 in 17 days. 40 on hand: 40 x 17 / 23 = 29.56, so 29 days, and 29 - 7 = 22 until the order.
  // 23 x (22 + 7 + 14) / 17 = 58.17, so 59 pieces, minus 40 = 19 (14 days at 1.35 a day).
  assert.deepEqual(pick({ sold: 23, back: 0, days: 17, on_hand: 40, reserved: 0, supplier_days: 7, keep_days: 14 }),
    { state: "ok", daysLeft: 29, runsOut: "2027-01-31", orderBy: "2027-01-24", quantity: 19 });
});

test("order soon starts 7 days before the order date", () => {
  assert.equal(pick({ supplier_days: 13 }).state, "soon");
  assert.equal(pick({ supplier_days: 12 }).state, "ok");
});

test("more promised than on the shelf: out today, and the order covers the missing pieces", () => {
  // 5 - 9 = -4. 2 x 45 = 90, plus the 4 missing = 94.
  assert.deepEqual(pick({ on_hand: 5, reserved: 9 }), { state: "now", daysLeft: 0, runsOut: today, orderBy: today, quantity: 94 });
});

test("few sales say not enough data and give no number", () => {
  const none = { daysLeft: null, runsOut: null, orderBy: null, quantity: null };
  assert.deepEqual(pick({ sold: 9, back: 0 }), { state: "not_enough", ...none });
  assert.deepEqual(pick({ days: 13 }), { state: "not_enough", ...none });
  assert.deepEqual(pick({ sold: 12, back: 12 }), { state: "not_enough", ...none });
  assert.deepEqual(pick({ sold: 0, back: 0, days: 0 }), { state: "no_sales", ...none });
  assert.equal(pick({ sold: 10, back: 0, days: 14 }).state, "ok", "exactly enough is enough");
});

test("without supplier days it says when stock runs out, but not when or how much to order", () => {
  assert.deepEqual(pick({ supplier_days: null }), { state: "no_supplier_days", daysLeft: 20, runsOut: "2027-01-22", orderBy: null, quantity: null });
  assert.equal(pick({ supplier_days: 0 }).state, "ok", "0 supplier days is a real answer");
});

test("what to order first comes first", () => {
  const rows = [
    { ...gel, name: "Quiet", sold: 0 }, { ...gel, name: "Fine", supplier_days: 1 }, { ...gel, name: "Late", supplier_days: 25 },
    { ...gel, name: "Soon" }, { ...gel, name: "Empty", on_hand: 0, reserved: 0 }, { ...gel, name: "New", days: 3 }, { ...gel, name: "Ask", supplier_days: null },
  ];
  assert.deepEqual(forecastAll(rows, today).map((f) => f.name), ["Empty", "Late", "Soon", "Ask", "Fine", "New", "Quiet"]);
});

test("the math is shown in words", () => {
  assert.equal(explain(forecast(gel, today)),
    "66 ordered in 30 days, minus 6 that came back OK, is about 2 a day. 50 on hand, minus 10 waiting to ship, is 40: about 20 days left. To cover 5 days until you order, 15 supplier days plus 30 days to keep, order 60.");
  assert.match(explain(forecast({ ...gel, sold: 4, back: 0, days: 1 }, today)), /^4 ordered in 1 day\. A forecast needs at least 14 days and 10 pieces\.$/);
  assert.equal(formatRate(0.366), "0.37");
  assert.equal(formatRate(12.34), "12.3");
});

test("order soon never says to order 0", () => {
  // 20 days left, supplier 15, keep 3: 2 x (5 + 15 + 3) = 46, minus 40 = 6.
  assert.deepEqual([pick({ keep_days: 3 }).state, pick({ keep_days: 3 }).quantity], ["soon", 6]);
});

test("the top line never says nothing to order while an answer is missing", () => {
  const sum = (...r: Partial<RestockRow>[]) => restockSummary(forecastAll(r.map((x) => ({ ...gel, ...x })), today));
  const ok = { supplier_days: 1 }, ask = { supplier_days: null }, now = { supplier_days: 25 }, few = { days: 3 };
  assert.deepEqual(sum(ok, few), { text: "Nothing to order within a week, for the 1 product with enough data.", tone: "ok" });
  assert.deepEqual(sum(ok, ask), { text: "1 product needs supplier days before Verity can say when to order.", tone: "warn" });
  assert.deepEqual(sum(now, {}, ask, ask), { text: "1 to order now, 1 to order within a week. 2 products need supplier days before Verity can say when to order.", tone: "warn" });
  assert.deepEqual(sum(few), { text: "Not enough sales yet to forecast any product.", tone: "" });
});

test("dates and typed days", () => {
  assert.equal(daysSince("2026-12-30", today), 3);
  assert.equal(daysSince(null, today), null);
  assert.equal(parseDays(" 15 ", 0), 15);
  assert.equal(parseDays("0", 0), 0);
  for (const bad of ["0", "366", "1.5", "-2", "", "abc"]) assert.equal(parseDays(bad, 1), null, bad);
});
