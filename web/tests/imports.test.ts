// Unit tests for reading spreadsheet cells. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { formatPeso, parseMoney } from "../src/lib/money.ts";
import { buildRows, guessMapping, guessStatus, normalizePayment, parseDate } from "../src/lib/imports.ts";

test("money text becomes centavos without float errors", () => {
  assert.equal(parseMoney("₱1,299.50"), 129950);
  assert.equal(parseMoney("PHP 1299"), 129900);
  assert.equal(parseMoney("P 599"), 59900);
  assert.equal(parseMoney("(50)"), -5000);
  assert.equal(parseMoney("-12.345"), -1235);
  assert.equal(parseMoney(1299.5), 129950);
  assert.equal(parseMoney("0.1"), 10);
  assert.equal(parseMoney(""), null);
  assert.throws(() => parseMoney("abc"));
  assert.equal(formatPeso(-123456), "−₱1,234.56");
});

test("dates in the usual export formats", () => {
  assert.equal(parseDate("2026-12-01 14:33"), "2026-12-01");
  assert.equal(parseDate("12/01/2026"), "2026-12-01");
  assert.equal(parseDate("25/12/2026"), "2026-12-25");
  assert.equal(parseDate("01/12/2026", true), "2026-12-01");
  assert.equal(parseDate("Dec 1, 2026"), "2026-12-01");
  assert.equal(parseDate("1 December 2026"), "2026-12-01");
  assert.equal(parseDate("46357"), "2026-12-01");
  assert.equal(parseDate("2026-02-30"), null);
  assert.equal(parseDate("13/13/2026"), null);
});

test("status and payment words", () => {
  assert.equal(guessStatus("Completed"), "delivered");
  assert.equal(guessStatus("To Ship"), "confirmed");
  assert.equal(guessStatus("In Transit"), "shipped");
  assert.equal(guessStatus("Return to Sender"), "returned_to_seller");
  assert.equal(guessStatus("Failed Delivery"), "failed_delivery");
  assert.equal(guessStatus("Cancelled"), "cancelled");
  assert.equal(guessStatus("weird"), null);
  assert.equal(normalizePayment("Cash on Delivery", false, "cod"), "cod");
  assert.equal(normalizePayment("GCash", false, "cod"), "prepaid");
  assert.equal(normalizePayment("", false, "cop"), "cop");
  assert.equal(normalizePayment("COD", true, "cod"), "marketplace");
});

test("columns are guessed and rows converted, bad rows reported by row number", () => {
  const headers = ["Order ID", "Order Status", "Order Creation Date", "Product Name", "SKU Reference No.", "Deal Price", "Quantity", "Commission Fee", "Tracking Number*"];
  const m = guessMapping("orders", headers);
  assert.deepEqual([m.ref, m.status, m.date, m.product, m.sku, m.unit_price, m.qty, m.platform_fee, m.tracking], headers);
  const r = buildRows("orders", headers, [
    ["A1", "Completed", "2026-12-01 10:00", "Serum", "S1", "599.00", "2", "-60", "T1"],
    ["A2", "???", "2026-12-01", "X", "", "1", "1", "", ""],
    ["", "", "", "", "", "", "", "", ""],
  ], { fields: m }, { source: "shopee", defaultPayment: "cod" });
  assert.deepEqual(r.rows, [{ row: 2, ref: "A1", date: "2026-12-01", product: "Serum", qty: 2, unit_price: 59900, sku: "S1",
    status: "delivered", platform_fee: 6000, tracking: "T1", channel: "shopee", payment: "marketplace" }]);
  assert.deepEqual(r.errors, [{ row: 3, ref: "A2", message: 'unknown status "???" — choose what it means in the status list' }]);
});

test("an order file can carry a campaign column, and other files are not mistaken for it", () => {
  const cols = ["Order ID", "Order Date", "Product Name", "Price", "Campaign Name"];
  const fields = guessMapping("orders", cols);
  assert.equal(fields.campaign, "Campaign Name");
  assert.equal(fields.customer_name, undefined, "a campaign is never read as the buyer's name");
  const { rows, errors } = buildRows("orders", cols, [["A-1", "2026-12-01", "Serum", "100", " Serum Video "], ["A-2", "2026-12-01", "Serum", "100", ""]], { fields }, { source: "facebook" });
  assert.equal(errors.length, 0);
  assert.equal(rows[0].campaign, "Serum Video");
  assert.ok(!("campaign" in rows[1]), "a blank cell is no tag");
  assert.equal(guessMapping("orders", ["Order ID", "Order Date", "Product Name", "Price", "Upload Name"]).campaign, undefined);
});
