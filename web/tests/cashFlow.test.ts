// Unit tests for the cash flow calendar. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCashFlow, expectedPayout, nextMonth, parseCash, weeks, type CashOrder } from "../src/lib/profit/cashFlow.ts";

const today = "2026-12-22";
const order = (over: Partial<CashOrder> = {}): CashOrder => ({
  status: "delivered", payment_method: "cod", collected_by: "courier", channel: "facebook",
  order_date: "2026-12-15", shipped_on: "2026-12-16", delivered_on: "2026-12-20", payment_due_date: null,
  settlement_status: "pending", collect_amount_centavos: 50000, collection_fee_centavos: 1000, platform_fee_centavos: 0,
  ...over,
});
const base = { today, orders: [], deliveryRateBps: 8000, adSpend: [], expenses: [], cashOnHandCentavos: null };

test("a delivered COD order pays out 5 days after delivery, minus the COD fee", () => {
  assert.deepEqual(expectedPayout(order(), today, 8000), { date: "2026-12-25", centavos: 49000, late: false });
});

test("a payout past its usual date is late, not counted in the calendar", () => {
  const p = expectedPayout(order({ delivered_on: "2026-12-01" }), today, 8000)!;
  assert.equal(p.late, true);
  const cf = buildCashFlow({ ...base, orders: [order({ delivered_on: "2026-12-01" })] });
  assert.deepEqual(cf.late, { count: 1, centavos: 49000 });
  assert.equal(cf.totalIn, 0);
});

test("marketplace payouts use the platform's days and take its fee off", () => {
  const p = expectedPayout(order({ collected_by: "platform", channel: "tiktok", payment_method: "marketplace", collection_fee_centavos: 0, platform_fee_centavos: 4970 }), today, 8000)!;
  assert.deepEqual(p, { date: "2026-12-28", centavos: 45030, late: false });
});

test("orders on the way count at the delivery rate", () => {
  const p = expectedPayout(order({ status: "shipped", delivered_on: null, shipped_on: "2026-12-21" }), today, 8000)!;
  // arrives Dec 24, paid Dec 29, 80% of 490
  assert.deepEqual(p, { date: "2026-12-29", centavos: 39200, late: false });
  const q = expectedPayout(order({ status: "pending", delivered_on: null, shipped_on: null, order_date: "2026-12-10" }), today, 8000)!;
  // late to ship: ships today, arrives Dec 25, paid Dec 30
  assert.equal(q.date, "2026-12-30");
});

test("settled, prepaid and returned orders bring nothing", () => {
  assert.equal(expectedPayout(order({ settlement_status: "settled" }), today, 8000), null);
  assert.equal(expectedPayout(order({ settlement_status: "not_applicable", collected_by: "seller" }), today, 8000), null);
  assert.equal(expectedPayout(order({ status: "refused" }), today, 8000), null);
});

test("credit terms pay on the due date", () => {
  const p = expectedPayout(order({ payment_method: "credit_terms", collected_by: "seller", payment_due_date: "2027-01-05" }), today, 8000)!;
  assert.deepEqual(p, { date: "2027-01-05", centavos: 50000, late: false });
});

test("ads at the last 14 days' pace and monthly bills go out", () => {
  const cf = buildCashFlow({
    ...base,
    adSpend: [{ spend_date: "2026-12-20", amount_centavos: 140000 }],
    expenses: [{ expense_date: "2026-12-05", amount_centavos: 500000 }, { expense_date: "2026-11-25", amount_centavos: 100 }],
  });
  assert.equal(cf.adPerDay, 10000);
  const jan5 = cf.days.find((d) => d.date === "2027-01-05")!;
  assert.equal(jan5.outCentavos, 500000 + 10000);
  // Nov 25 repeats Dec 25, inside the 30 days
  assert.equal(cf.days.find((d) => d.date === "2026-12-25")!.outCentavos, 100 + 10000);
});

test("cash on hand sets the start and finds the dip", () => {
  const cf = buildCashFlow({
    ...base,
    cashOnHandCentavos: 300000,
    orders: [order()],
    expenses: [{ expense_date: "2026-12-01", amount_centavos: 400000 }],
  });
  // ₱3,000 on hand, ₱490 payout on Dec 25, then the ₱4,000 bill repeats on Jan 1: short by ₱510
  assert.equal(cf.dip, true);
  assert.deepEqual(cf.lowest, { date: "2027-01-01", balanceCentavos: 300000 - 400000 + 49000 });
  const noBill = buildCashFlow({ ...base, cashOnHandCentavos: 300000, orders: [order()] });
  assert.equal(noBill.dip, false);
});

test("days group into weeks", () => {
  const cf = buildCashFlow(base);
  const w = weeks(cf.days);
  assert.equal(w.length, 5);
  assert.equal(w[0].from, today);
  assert.equal(w[4].to, "2027-01-20");
});

test("next month keeps the day inside the month", () => {
  assert.equal(nextMonth("2026-12-05"), "2027-01-05");
  assert.equal(nextMonth("2027-01-31"), "2027-02-28");
});

test("cash input", () => {
  assert.equal(parseCash("₱25,000.50"), 2500050);
  assert.equal(parseCash("-1000"), -100000);
  assert.equal(parseCash(""), null);
  assert.equal(parseCash("abc"), null);
});
