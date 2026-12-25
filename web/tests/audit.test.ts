// Unit tests for the Profit Leak Audit. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildAudit, type AuditInput } from "../src/lib/profit/audit.ts";

const base: AuditInput = {
  salesCentavos: 10_000_00,
  feesCentavos: 1_500_00,
  adSpendCentavos: 0,
  deliveredProfitCentavos: 3_000_00,
  estimatedProfitCentavos: 2_500_00,
  hasPayoutReport: true,
  rtsLossCentavos: 0,
  rtsCount: 0,
  finishedOrders: 40,
  rtsRateBps: 0,
  owedCentavos: 0,
  productsMissingCost: 0,
  losers: [],
  toClaim: { count: 0, centavos: 0 },
};

test("a clean shop has no leaks and nothing found", () => {
  const a = buildAudit(base);
  assert.equal(a.leaks.length, 0);
  assert.equal(a.foundCentavos, 0);
  assert.equal(a.empty, false);
  assert.deepEqual(a.warnings, []);
});

test("no orders at all is an empty audit", () => {
  const a = buildAudit({ ...base, salesCentavos: 0, finishedOrders: 0 });
  assert.equal(a.empty, true);
});

test("leaks add up and the biggest comes first", () => {
  const a = buildAudit({
    ...base,
    losers: [{ name: "Serum", profitCentavos: -300_00 }, { name: "Soap", profitCentavos: -50_00 }, { name: "Cream", profitCentavos: 100_00 }],
    rtsLossCentavos: -900_00, // SQL gives the loss as a negative number
    rtsCount: 6,
    rtsRateBps: 1500,
    toClaim: { count: 2, centavos: 500_00 },
  });
  assert.deepEqual(a.leaks.map((l) => l.key), ["returns", "claims", "losing"]);
  assert.equal(a.leaks[2].centavos, 350_00); // profitable products are not counted
  assert.equal(a.foundCentavos, 900_00 + 500_00 + 350_00);
  assert.match(a.leaks[2].detail, /Serum/);
  assert.equal(a.leaks.find((l) => l.key === "claims")!.sure, "verified");
});

test("ads are a leak only when they cost more than delivered orders earned", () => {
  assert.equal(buildAudit({ ...base, adSpendCentavos: 2_000_00 }).leaks.length, 0);
  const a = buildAudit({ ...base, adSpendCentavos: 4_000_00 });
  assert.equal(a.leaks[0].key, "ads");
  assert.equal(a.leaks[0].centavos, 1_000_00);
});

test("warns when costs are missing or no payout report is in", () => {
  const a = buildAudit({ ...base, productsMissingCost: 3, hasPayoutReport: false });
  assert.equal(a.warnings.length, 2);
  assert.match(a.warnings[0], /3 products have no cost/);
});

test("fees show as a share of sales", () => {
  const a = buildAudit(base);
  assert.equal(a.facts.find((f) => f.label === "Fees took")!.value, "15%");
});

test("pesos already counted on losing products are not counted again under ads", () => {
  // Delivered profit 1,000 includes a product losing 500, so the other products earned 1,500.
  const a = buildAudit({ ...base, deliveredProfitCentavos: 1_000_00, adSpendCentavos: 2_000_00, losers: [{ name: "Serum", profitCentavos: -500_00 }] });
  assert.equal(a.leaks.find((l) => l.key === "ads")!.centavos, 500_00);
  assert.equal(a.foundCentavos, 1_000_00);
});
