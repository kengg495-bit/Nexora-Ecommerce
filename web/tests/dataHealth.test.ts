// Unit tests for the Data Health check. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { askWho, checkHealth, EXAMPLES, healthSummary, type HealthInput } from "../src/lib/dataHealth.ts";

const none = { count: 0, examples: [] };
const clean: HealthInput = { noCost: none, staleOrders: none, adsNoCampaign: { ...none, centavos: 0 }, notCounted: none };
const planted: HealthInput = {
  noCost: { count: 2, examples: ["Test Serum", "Test Soap"] },
  staleOrders: { count: 1, examples: ["T-1"] },
  adsNoCampaign: { count: 3, examples: ["2026-12-20 · meta"], centavos: 150_000 },
  notCounted: { count: 1200, examples: ["Test Soap"] },
};
const states = (i: HealthInput) => checkHealth(i).map((c) => `${c.key}:${c.state}`);

test("clean data shows no warning", () => {
  const c = checkHealth(clean);
  assert.equal(c.length, 4);
  assert.ok(c.every((x) => x.state === "ok" && !x.fix && x.examples.length === 0));
  assert.deepEqual(healthSummary(c), { text: "Your data is complete. Nothing to fix.", tone: "good" });
});

test("every planted mistake is found, what bends the profit most first", () => {
  const c = checkHealth(planted);
  assert.deepEqual(states(planted), ["no_cost:fix", "stale_orders:fix", "ads_no_campaign:fix", "not_counted:fix"]);
  assert.match(c[0].title, /^2 products have no cost$/);
  assert.match(c[1].title, /^1 order has no final status/);
  assert.match(c[2].detail, /^₱1,500 in the last 30 days/);
  assert.match(c[3].title, /^1,200 products were never counted$/);
  assert.ok(c.every((x) => x.fix && x.href.startsWith("/")), "each says how to fix it and links to a page");
  assert.equal(healthSummary(c).text, "4 things to fix. Start at the top.");
});

test("each mistake is found on its own and comes before what is fine", () => {
  for (const key of ["noCost", "staleOrders", "adsNoCampaign", "notCounted"] as const) {
    const got = checkHealth({ ...clean, [key]: planted[key] });
    assert.equal(got.filter((c) => c.state === "fix").length, 1, key);
    assert.equal(got[0].state, "fix", key);
    assert.equal(healthSummary(got).text, "1 thing to fix. Start at the top.");
  }
});

test("a check that could not run is never shown as fine", () => {
  const c = checkHealth({ ...clean, staleOrders: null });
  assert.equal(c[0].key, "stale_orders");
  assert.equal(c[0].state, "unknown");
  assert.deepEqual(healthSummary(c), { text: "Nothing found so far. 1 check could not run.", tone: "warn" });
  assert.match(healthSummary(checkHealth({ ...planted, noCost: null })).text, /^3 things to fix.*1 check could not run\.$/);
});

test("a cut-off ad total says at least, and examples are limited", () => {
  const c = checkHealth({ ...clean, adsNoCampaign: { count: 1500, examples: Array(9).fill("x"), centavos: 100, capped: true } });
  assert.match(c[0].detail, /^At least ₱1 /);
  assert.equal(c[0].examples.length, EXAMPLES);
});

test("each role is told who can fix what it cannot", () => {
  const asks = (role: "owner" | "finance" | "viewer") => checkHealth(planted).filter((c) => askWho(c, role)).map((c) => c.key);
  assert.deepEqual(asks("owner"), []);
  assert.deepEqual(asks("finance"), ["ads_no_campaign", "not_counted"]);
  assert.equal(asks("viewer").length, 4);
  assert.equal(askWho(checkHealth(planted)[2], "finance"), "Your role cannot change this. Ask: Owner, Admin.");
});
