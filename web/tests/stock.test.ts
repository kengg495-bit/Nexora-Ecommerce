// Unit tests for the Stock page helpers. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { countMessage, parseQty, sortForStock, stockLevel, stockSummary } from "../src/lib/stock.ts";

const p = (name: string, on: number, low = 5, tracked = true) =>
  ({ id: name, name, sku: null, stock_tracked: tracked, stock_on_hand: on, low_stock_at: low });

test("levels: out, low at or below the alert, ok, not counted", () => {
  assert.equal(stockLevel(p("a", 0)), "out");
  assert.equal(stockLevel(p("a", -2)), "out");
  assert.equal(stockLevel(p("a", 5)), "low");
  assert.equal(stockLevel(p("a", 6)), "ok");
  assert.equal(stockLevel(p("a", 0, 5, false)), "not_counted");
});

test("sort: out first, then low with the fewest first, then by name", () => {
  const order = sortForStock([p("Zeta", 50), p("Beta", 3), p("Alpha", 0), p("Gamma", 1), p("New", 0, 5, false)]).map((x) => x.name);
  assert.deepEqual(order, ["Alpha", "Gamma", "Beta", "Zeta", "New"]);
  assert.deepEqual(stockSummary([p("a", 0), p("b", 2), p("c", 9), p("d", 0, 5, false)]), { out: 1, low: 1, ok: 1, not_counted: 1 });
});

test("quantities people type", () => {
  assert.equal(parseQty("12"), 12);
  assert.equal(parseQty(" 1,200 "), 1200);
  assert.equal(parseQty("-3"), -3);
  assert.equal(parseQty("2.5"), null);
  assert.equal(parseQty(""), null);
  assert.equal(parseQty("abc"), null);
});

test("count messages say the difference only after saving", () => {
  assert.equal(countMessage({ before: 0, change: 20, after: 20, first_count: true }, "Gel"), "Gel: started tracking at 20.");
  assert.equal(countMessage({ before: 12, change: 0, after: 12, first_count: false }, "Gel"), "Gel: 12, matches what Verity expected.");
  assert.equal(countMessage({ before: 12, change: -2, after: 10, first_count: false }, "Gel"),
    "Gel: counted 10, Verity expected 12 (2 missing). Saved as 10.");
});
