// Unit tests for the Orders board steps. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { ageDays, laneOf, planStep } from "../src/lib/orders/orderFlow.ts";

const NOW = "2026-12-20T03:00:00.000Z";

test("each status sits in its lane; finished orders leave the board", () => {
  const o = (status: string, returned_at: string | null = null, return_condition: string | null = null) => ({ status, returned_at, return_condition });
  assert.equal(laneOf(o("pending")), "confirm");
  assert.equal(laneOf(o("confirmed")), "ship");
  assert.equal(laneOf(o("shipped")), "on_the_way");
  assert.equal(laneOf(o("refused")), "returning");
  assert.equal(laneOf(o("refused", NOW, "resellable")), null);
  assert.equal(laneOf(o("unclaimed", null, "lost")), null);
  assert.equal(laneOf(o("delivered")), "delivered");
  assert.equal(laneOf(o("cancelled")), null);
});

test("ship needs a courier, cleans the tracking number and stamps the time", () => {
  assert.equal(planStep("ship", { courier: " " }, NOW), "Pick the courier first.");
  const p = planStep("ship", { courier: "J&T", tracking: " JT 7700 0001 " }, NOW);
  assert.ok(typeof p !== "string");
  assert.deepEqual(p.from, ["confirmed", "pending"]);
  assert.deepEqual(p.patch, { status: "shipped", courier: "J&T", tracking_number: "JT77000001", shipped_at: NOW });
});

test("shipping with a blank tracking box keeps the old tracking number", () => {
  const p = planStep("ship", { courier: "LBC", tracking: "  " }, NOW);
  assert.ok(typeof p !== "string");
  assert.equal("tracking_number" in p.patch, false);
});

test("a return needs a reason; got back needs a condition; lost keeps no return date", () => {
  assert.equal(planStep("rts", { reason: "shipped" }, NOW), "Pick why it came back.");
  const r = planStep("rts", { reason: "refused" }, NOW);
  assert.ok(typeof r !== "string");
  assert.deepEqual(r.patch, { status: "refused", rts_reason: "Buyer refused" });
  assert.equal(planStep("got_back", {}, NOW), "Pick the condition of the item.");
  const lost = planStep("got_back", { condition: "lost" }, NOW);
  assert.ok(typeof lost !== "string");
  assert.deepEqual(lost.patch, { return_condition: "lost", returned_at: null });
  assert.equal(lost.needsNotReturned, true);
  const ok = planStep("got_back", { condition: "resellable" }, NOW);
  assert.ok(typeof ok !== "string" && ok.patch.returned_at === NOW);
});

test("confirm and deliver only from the right place", () => {
  const c = planStep("confirm", {}, NOW);
  const d = planStep("deliver", {}, NOW);
  assert.ok(typeof c !== "string" && typeof d !== "string");
  assert.deepEqual(c.from, ["pending"]);
  assert.deepEqual(d.from, ["shipped"]);
  assert.equal(d.patch.delivered_at, NOW);
});

test("age in whole days", () => {
  assert.equal(ageDays("2026-12-17", "2026-12-20"), 3);
  assert.equal(ageDays("2026-12-21", "2026-12-20"), 0);
});
