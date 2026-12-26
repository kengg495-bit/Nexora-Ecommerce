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

test("the size in a product name is a weight; doses, clothes sizes and phones are not", () => {
  for (const [n, g] of [["Rice 5kg", 5000], ["Body Scrub 250 g", 250], ["Glow Serum 30ml", 30], ["Soap 1.5L", 1500], ["Rice 1,500 g", 1500],
    ["Rice 1,000g", 1000], ["Rice 5 kilos", 5000], ["Whey 5lbs", 2270], ["Soap 3x250g", 750], ["Coffee 250g x 12", 3000]] as const) assert.equal(gramsInName(n), g, n);
  for (const n of ["Vitamin C 1000mg", "Shirt 2 L", "Shirt 2XL", "Mug", "5G Phone", "4G Router"]) assert.equal(gramsInName(n), null, n);
  for (const n of ["Coffee 250g 3-pack", "Soap 100g + 50g", "Tea 20g 10 sachets", "Rice 500kg"]) assert.equal(gramsInName(n), "unclear", n);
});

test("an order weighs its products, or the usual parcel, whichever is heavier", () => {
  const one = (product_name: string, quantity: number, weight: number | null = null) => ({ product_name, quantity, weight });
  assert.deepEqual(parcelGrams([one("A", 2, 120)], 500), { grams: 240, exact: true, ask: "" });
  assert.deepEqual(parcelGrams([one("Mug", 1)], 500), { grams: 500, exact: false, ask: "" });
  assert.deepEqual(parcelGrams([one("Rice 5kg", 2)], 500), { grams: 10000, exact: false, ask: "" });
});

test("Verity asks instead of guessing too light", () => {
  const one = (product_name: string, quantity: number, weight: number | null = null) => ({ product_name, quantity, weight });
  assert.equal(parcelGrams([one("Mug", 20)], 500).ask, "Mug");
  assert.equal(parcelGrams([one("Pan", 1, 3000), one("Pot", 1)], 500).ask, "Pot");
  assert.equal(parcelGrams([one("Coffee 250g 3-pack", 1)], 500).ask, "Coffee 250g 3-pack");
});
