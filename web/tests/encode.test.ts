// Unit tests for the "Encode an order" helpers. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeRef, matchProduct, normalizePhone, todayManila } from "../src/lib/encode.ts";

test("Philippine mobile numbers become 09XXXXXXXXX", () => {
  assert.equal(normalizePhone("+63 917 123 4567"), "09171234567");
  assert.equal(normalizePhone("639171234567"), "09171234567");
  assert.equal(normalizePhone("0917-123-4567"), "09171234567");
  assert.equal(normalizePhone("9171234567"), "09171234567");
  assert.equal(normalizePhone(" (02) 8123 4567 "), "(02) 8123 4567");
  assert.equal(normalizePhone(""), "");
});

test("order numbers use the Manila date", () => {
  const late = new Date("2026-12-18T17:30:00Z"); // 01:30 on Dec 19 in Manila
  assert.match(makeRef(late, () => 0), /^ENC-261219-AAAA$/);
  assert.equal(todayManila(late), "2026-12-19");
});

test("products are matched by SKU, name, then shared words", () => {
  const products = [
    { id: "1", name: "Glow Serum 30ml", sku: "SER-01", price: 59900 },
    { id: "2", name: "Kojic Soap", sku: null, price: 19900 },
  ];
  assert.equal(matchProduct("ser-01", products)?.id, "1");
  assert.equal(matchProduct("kojic soap", products)?.id, "2");
  assert.equal(matchProduct("2 glow serum po", products)?.id, "1");
  assert.equal(matchProduct("soap", products)?.id, "2");
  assert.equal(matchProduct("lip tint", products), null);
  assert.equal(matchProduct("", products), null);
});
