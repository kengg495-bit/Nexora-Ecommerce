// Unit tests for the "Verity saved you" box. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { averageShipping, buildSavedYou, refusedParcelLoss } from "../src/lib/profit/savedYou.ts";

const none = { wonClaims: [], codStopped: 0, avgShippingCentavos: null, rtsFeeBps: 10000 };

test("nothing recorded means an empty box, not a zero claim", () => {
  const s = buildSavedYou(none);
  assert.equal(s.empty, true);
  assert.equal(s.totalCentavos, 0);
  assert.deepEqual(s.lines, []);
});

test("won claims add up the amounts the person recorded", () => {
  const s = buildSavedYou({ ...none, wonClaims: [{ amount_centavos: 51000 }, { amount_centavos: 15000 }] });
  assert.equal(s.totalCentavos, 66000);
  assert.equal(s.lines[0].key, "claims");
  assert.equal(s.lines[0].count, 2);
});

test("a refused parcel loses shipping out and back; goods come back", () => {
  assert.equal(refusedParcelLoss(8500, 10000), 17000);
  assert.equal(refusedParcelLoss(8500, 5000), 12750);
});

test("stopped risky COD orders are priced from the average shipping", () => {
  const s = buildSavedYou({ ...none, codStopped: 3, avgShippingCentavos: 8500 });
  assert.equal(s.lines[0].key, "cod");
  assert.equal(s.lines[0].centavos, 3 * 17000);
  assert.equal(s.totalCentavos, 51000);
  assert.match(s.lines[0].detail, /Estimate/);
});

test("without shipping costs the COD line shows a count but no pesos", () => {
  const s = buildSavedYou({ ...none, codStopped: 2, avgShippingCentavos: null });
  assert.equal(s.empty, false);
  assert.equal(s.lines[0].centavos, null);
  assert.equal(s.totalCentavos, 0);
});

test("both lines together", () => {
  const s = buildSavedYou({ wonClaims: [{ amount_centavos: 10000 }], codStopped: 1, avgShippingCentavos: 9000, rtsFeeBps: 10000 });
  assert.deepEqual(s.lines.map((l) => l.key), ["claims", "cod"]);
  assert.equal(s.totalCentavos, 10000 + 18000);
});

test("bad amounts never make the total go down", () => {
  const s = buildSavedYou({ ...none, wonClaims: [{ amount_centavos: -500 }, { amount_centavos: Number.NaN }] });
  assert.equal(s.totalCentavos, 0);
});

test("average shipping ignores orders with no shipping cost", () => {
  assert.equal(averageShipping([]), null);
  assert.equal(averageShipping([{ shipping_cost_centavos: 0 }]), null);
  assert.equal(averageShipping([{ shipping_cost_centavos: 8000 }, { shipping_cost_centavos: 9000 }, { shipping_cost_centavos: 0 }]), 8500);
});
