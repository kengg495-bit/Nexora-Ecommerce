// Unit tests for the Getting started checklist. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildChecklist, type ChecklistInput } from "../src/lib/checklist.ts";

const fresh: ChecklistInput = { hasOrders: false, products: 0, productsMissingCost: 0, hasPayoutReport: false, hasShipDetails: false, teamSize: 1, openInvites: 0 };

test("a new business has nothing done and starts with the orders", () => {
  const c = buildChecklist(fresh);
  assert.equal(c.doneCount, 0);
  assert.equal(c.total, 5);
  assert.equal(c.next?.key, "orders");
  assert.equal(c.allDone, false);
});

test("shipping is not asked while it cannot be saved", () => {
  assert.equal(buildChecklist({ ...fresh, hasShipDetails: null }).total, 4);
});

test("costs are done only when every product has one", () => {
  assert.equal(buildChecklist({ ...fresh, products: 5, productsMissingCost: 2 }).steps[1].done, false);
  assert.match(buildChecklist({ ...fresh, products: 5, productsMissingCost: 2 }).steps[1].detail, /2 of 5 products/);
  assert.equal(buildChecklist({ ...fresh, products: 5, productsMissingCost: 0 }).steps[1].done, true);
  assert.equal(buildChecklist({ ...fresh, products: 0 }).steps[1].done, false, "no products is not done");
});

test("an open invite counts as inviting the team", () => {
  assert.equal(buildChecklist({ ...fresh, openInvites: 1 }).steps[4].done, true);
  assert.equal(buildChecklist({ ...fresh, teamSize: 2 }).steps[4].done, true);
});

test("next is the first step not done, and all done ends it", () => {
  const c = buildChecklist({ ...fresh, hasOrders: true, products: 3 });
  assert.equal(c.next?.key, "payout");
  const all = buildChecklist({ hasOrders: true, products: 3, productsMissingCost: 0, hasPayoutReport: true, hasShipDetails: true, teamSize: 2, openInvites: 0 });
  assert.equal(all.allDone, true);
  assert.equal(all.next, null);
});
