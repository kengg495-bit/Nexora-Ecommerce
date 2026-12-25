// Unit tests for the Move-in Assistant (column matching). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { assistMapping } from "../src/lib/imports/moveIn.ts";

test("known column names are matched by name", () => {
  const r = assistMapping("orders", ["Order ID", "Order Date", "Product Name", "Deal Price", "Phone Number"], []);
  assert.equal(r.fields.ref, "Order ID");
  assert.equal(r.fields.customer_phone, "Phone Number");
  assert.equal(r.how.ref.by, "name");
});

test("Taglish and short names are matched as similar names", () => {
  const r = assistMapping("orders", ["Petsa", "Pangalan", "CP No", "Dami", "Presyo"], []);
  assert.equal(r.fields.date, "Petsa");
  assert.equal(r.fields.customer_name, "Pangalan");
  assert.equal(r.fields.customer_phone, "CP No");
  assert.equal(r.fields.qty, "Dami");
  assert.equal(r.fields.unit_price, "Presyo");
  assert.equal(r.how.customer_phone.by, "similar");
});

test("unnamed columns are matched by what the cells contain", () => {
  const headers = ["Col A", "Col B", "Col C", "Col D"];
  const rows = [
    ["0999 000 1111", "2026-12-01", "Delivered", "COD"],
    ["09990002222", "2026-12-02", "Returned", "GCash"],
    ["+63 999 000 3333", "2026-12-03", "In transit", "COD"],
  ];
  const r = assistMapping("orders", headers, rows);
  assert.equal(r.fields.customer_phone, "Col A");
  assert.equal(r.fields.date, "Col B");
  assert.equal(r.fields.status, "Col C");
  assert.equal(r.fields.payment, "Col D");
  assert.equal(r.how.customer_phone.by, "content");
});

test("a column is never used twice and close-but-wrong names are left alone", () => {
  const r = assistMapping("orders", ["Shipping Cost", "Order No"], []);
  assert.notEqual(r.fields.shipping_fee_charged, "Shipping Cost");
  const cols = Object.values(r.fields);
  assert.equal(new Set(cols).size, cols.length);
});
