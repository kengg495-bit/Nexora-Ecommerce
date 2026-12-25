// Unit tests for the free (no-AI) order reader. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { freeReadOrder } from "../src/lib/orders/freeReader.ts";

const products = [
  { id: "p1", name: "Glow Serum 30ml", sku: "SER-01", price: 59900 },
  { id: "p2", name: "Kojic Soap 3-pack", sku: null, price: 19900 },
  { id: "p3", name: "Lip Tint Duo", sku: null, price: 25000 },
];

test("a usual Taglish COD order", () => {
  const r = freeReadOrder(
    `Hi po! Order ko po 2 pcs Glow Serum, COD po
Lia Cruz 0917 123 4567
12 Mabini St, Brgy. San Roque, Quezon City
Pakitawag po bago ideliver`,
    products,
  );
  assert.equal(r.draft.customer_name, "Lia Cruz");
  assert.equal(r.draft.customer_phone, "09171234567");
  assert.equal(r.draft.payment, "cod");
  assert.equal(r.draft.address, "12 Mabini St, Brgy. San Roque");
  assert.equal(r.draft.city, "Quezon City");
  assert.equal(r.draft.province, "Metro Manila");
  assert.deepEqual(r.draft.items.map((i) => [i.product_id, i.qty, i.price]), [["p1", "2", "599.00"]]);
  assert.match(r.draft.notes, /Pakitawag/);
});

test("a labelled order form with two items", () => {
  const r = freeReadOrder(
    `Name: Ana Reyes
Contact: +63 918 555 1234
Address: Blk 4 Lot 9 Phase 2, Brgy. Molino III, Bacoor, Cavite
Order:
Kojic soap x3
dalawang lip tint
SF: 85`,
    products,
  );
  assert.equal(r.draft.customer_name, "Ana Reyes");
  assert.equal(r.draft.customer_phone, "09185551234");
  assert.equal(r.draft.city, "Bacoor");
  assert.equal(r.draft.province, "Cavite");
  assert.equal(r.draft.address, "Blk 4 Lot 9 Phase 2, Brgy. Molino III");
  assert.deepEqual(r.draft.items.map((i) => [i.product_id, i.qty]), [["p2", "3"], ["p3", "2"]]);
  assert.equal(r.draft.shipping_fee, "85.00");
});

test("a GCash receipt means paid, with amount and reference", () => {
  const r = freeReadOrder(
    `GCash
You have sent PHP 1,248.00 to JUAN D.
Ref No. 1234 567 890123
Dec 18, 2026 4:32 PM`,
    products,
  );
  assert.equal(r.draft.payment, "prepaid");
  assert.equal(r.paid, "1248.00");
  assert.equal(r.reference, "1234567890123");
  assert.match(r.draft.notes, /Payment ref 1234567890123/);
});

test("it warns instead of guessing", () => {
  const r = freeReadOrder("pabili po", products);
  assert.equal(r.draft.customer_name, "");
  assert.equal(r.draft.customer_phone, "");
  assert.ok(r.warnings.some((w) => w.includes("No address")));
  assert.ok(r.warnings.some((w) => w.includes("No product")));
  const two = freeReadOrder("Rey Santos 09171112222 or 09183334444", products);
  assert.ok(two.warnings.some((w) => w.includes("More than one phone")));
});
