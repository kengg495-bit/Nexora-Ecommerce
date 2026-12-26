// Unit tests for the shipping details Verity asks once. Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { gramsInName, kilosToGrams, parcelGrams, parseShipDetails, readShipDetails } from "../src/lib/shipDetails.ts";

const typed: Record<string, string> = {
  ship_name: " Testing  Shop ", ship_phone: "0918 000 0000", ship_street: "1 Test Rd", ship_city: "Makati City", ship_province: "Metro Manila",
  ship_weight: "0.5", ship_category: "PARCEL",
};
const parse = (over: Partial<Record<string, string>> = {}) => parseShipDetails((k) => ({ ...typed, ...over })[k] ?? "");

test("kilos become grams", () => {
  for (const [v, g] of [["0.5", 500], [".25", 250], ["1 kg", 1000], ["100", 100000]] as const) assert.equal(kilosToGrams(v), g);
  for (const v of ["", "0", "-1", "abc", "101", "1,5"]) assert.equal(kilosToGrams(v), null);
});

test("complete answers are saved and read back the same", () => {
  const d = parse();
  assert.ok(typeof d !== "string");
  assert.equal(d.sender.name, "Testing Shop");
  assert.deepEqual(readShipDetails({ ship_from: d.sender, parcel_weight_grams: d.weightGrams, parcel_category: d.category }), d);
});

test("a missing or wrong answer is asked again", () => {
  for (const over of [{ ship_city: " " }, { ship_phone: "123" }, { ship_weight: "" }, { ship_category: "X" }]) assert.equal(typeof parse(over), "string");
  assert.equal(readShipDetails(null), null);
  assert.equal(readShipDetails({ ship_from: null, parcel_weight_grams: null, parcel_category: "PARCEL" }), null);
  assert.equal(readShipDetails({ ship_from: { name: 5 }, parcel_weight_grams: 500, parcel_category: "PARCEL" }), null);
});

test("the size in a product name is a weight; doses and clothes sizes are not", () => {
  for (const [n, g] of [["Rice 5kg", 5000], ["Body Scrub 250 g", 250], ["Glow Serum 30ml", 30], ["Soap 1.5L", 1500]] as const) assert.equal(gramsInName(n), g);
  for (const n of ["Vitamin C 1000mg", "Shirt 2 L", "Shirt 2XL", "Mug", "Serum 30ml2x".slice(0, 5)]) assert.equal(gramsInName(n), null);
});

test("an order weighs its products, or the usual parcel, whichever is safer", () => {
  assert.deepEqual(parcelGrams([{ product_name: "A", quantity: 2, weight: 120 }], 500), { grams: 240, exact: true });
  assert.deepEqual(parcelGrams([{ product_name: "A", quantity: 2, weight: 120 }, { product_name: "Mug", quantity: 1, weight: null }], 500), { grams: 500, exact: false });
  assert.deepEqual(parcelGrams([{ product_name: "Rice 5kg", quantity: 2, weight: null }], 500), { grams: 10000, exact: false });
  assert.deepEqual(parcelGrams([], 500), { grams: 500, exact: false });
});
