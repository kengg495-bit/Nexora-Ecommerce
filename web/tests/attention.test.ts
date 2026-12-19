// Unit tests for the "Needs attention" list on Home. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildAttention, type AttentionInput } from "../src/lib/attention.ts";

const calm: AttentionInput = {
  unpaid: { count: 0, centavos: 0 },
  codToConfirm: 0,
  lateToShip: 0,
  overdueCentavos: 0,
  losers: [],
  productsMissingCost: 0,
  rtsRateBps: 800,
  finishedOrders: 40,
};

test("nothing to do gives an empty list", () => {
  assert.deepEqual(buildAttention(calm), []);
});

test("most money first, and only the first item gets the main button", () => {
  const items = buildAttention({
    ...calm,
    unpaid: { count: 3, centavos: 4_500_00 },
    losers: [{ name: "Test Mug", profitCentavos: -620_00 }],
    productsMissingCost: 2,
  });
  assert.deepEqual(items.map((i) => i.key), ["unpaid", "losing", "no_cost"]);
  assert.equal(items[0].primary, true);
  assert.equal(items.filter((i) => i.primary).length, 1);
  assert.match(items[0].detail, /3 delivered orders the courier/);
  assert.equal(items[0].title, "Not paid out after 10 days");
});

test("COD orders waiting for the buyer come before slow money", () => {
  const items = buildAttention({ ...calm, codToConfirm: 1, unpaid: { count: 1, centavos: 900_00 } });
  assert.equal(items[0].key, "cod_confirm");
  assert.match(items[0].title, /^1 risky COD order waiting/);
});

test("a high return rate needs enough finished orders before it shows", () => {
  assert.equal(buildAttention({ ...calm, rtsRateBps: 5000, finishedOrders: 2 }).length, 0);
  assert.equal(buildAttention({ ...calm, rtsRateBps: 3000, finishedOrders: 20 })[0].key, "rts");
});

test("losing product mentions the others", () => {
  const items = buildAttention({
    ...calm,
    losers: [{ name: "Test Mug", profitCentavos: -500_00 }, { name: "Test Cap", profitCentavos: -100_00 }],
  });
  assert.equal(items[0].title, "Test Mug is losing money");
  assert.match(items[0].detail, /1 more product too/);
});

test("a capped unpaid read says at least", () => {
  const items = buildAttention({ ...calm, unpaid: { count: 1000, centavos: 50_000_00, capped: true } });
  assert.match(items[0].detail, /^At least ₱50,000 · 1000\+ delivered orders the courier/);
});

test("stock: out of stock comes with the shipping items; only low is advice", () => {
  const out = buildAttention({ ...calm, stock: { out: 2, low: 1 }, lateToShip: 3 });
  assert.equal(out[0].key, "late_ship");
  assert.equal(out[1].key, "stock");
  assert.equal(out[1].title, "2 products are out of stock");
  assert.equal(out[1].href, "/stock?show=low");
  const low = buildAttention({ ...calm, stock: { out: 0, low: 1 } });
  assert.equal(low[0].title, "1 product is running low");
  assert.equal(buildAttention({ ...calm, stock: { out: 0, low: 0 } }).length, 0);
});
