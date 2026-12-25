// Unit tests for the COD Risk Check rules. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { confirmMessage, median, scoreCodRisk, type RiskInput } from "../src/lib/orders/codRisk.ts";

const base: RiskInput = {
  payment: "cod",
  phone: "0999 000 1111",
  address: "Blk 3 Lot 7 Mabini St, Brgy. Sample",
  city: "Pasig City",
  province: "Metro Manila",
  collectCentavos: 89_900,
  history: { delivered: 0, rts: 0, open: 0 },
  typicalCollectCentavos: 80_000,
};

test("prepaid orders carry no COD risk", () => {
  const r = scoreCodRisk({ ...base, payment: "prepaid", history: { delivered: 0, rts: 3, open: 0 } });
  assert.equal(r.level, "low");
  assert.equal(r.points, 0);
});

test("a first-time buyer with a full address is low risk", () => {
  const r = scoreCodRisk(base);
  assert.equal(r.level, "low");
  assert.ok(r.reasons.some((x) => x.includes("First order")));
});

test("a buyer who refused twice before is high risk", () => {
  const r = scoreCodRisk({ ...base, history: { delivered: 1, rts: 2, open: 0 } });
  assert.equal(r.level, "high");
});

test("a loyal buyer lowers the risk", () => {
  const loyal = scoreCodRisk({ ...base, address: "Marikina", city: "", history: { delivered: 4, rts: 0, open: 0 } });
  const fresh = scoreCodRisk({ ...base, address: "Marikina", city: "", history: { delivered: 0, rts: 0, open: 0 } });
  assert.ok(loyal.points < fresh.points);
});

test("weak address, bad phone and a big amount add up to high risk", () => {
  const r = scoreCodRisk({ ...base, phone: "0999 000", address: "Marikina lang po", city: "", collectCentavos: 400_000 });
  assert.equal(r.level, "high");
  assert.ok(r.reasons.some((x) => x.includes("phone")));
  assert.ok(r.reasons.some((x) => x.includes("barangay")));
  assert.ok(r.reasons.some((x) => x.includes("3 times")));
});

test("cash on pickup is checked like COD", () => {
  assert.equal(scoreCodRisk({ ...base, payment: "cop", history: { delivered: 0, rts: 2, open: 0 } }).level, "high");
});

test("the confirmation message is short Taglish with the details", () => {
  const m = confirmMessage({ name: "Juan Test Dela Cruz", shop: "Mimi Shop", items: "3 Kape Mix", amount: "₱450.00", city: "Marikina City" });
  assert.match(m, /^Hi Juan! Si Mimi Shop po ito\./);
  assert.ok(m.includes("3 Kape Mix") && m.includes("₱450.00 COD") && m.includes("Marikina City") && m.includes("YES"));
});

test("median of amounts", () => {
  assert.equal(median([]), null);
  assert.equal(median([300, 100, 200]), 200);
  assert.equal(median([100, 200, 0, 300, 400]), 250);
});
