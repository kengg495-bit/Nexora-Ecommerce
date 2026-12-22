// Unit tests for the help tips. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { closedTips, closeTip, TIP_PAGES, TIPS } from "../src/lib/helpTips.ts";

test("every main page has a short tip", () => {
  for (const p of TIP_PAGES) {
    assert.match(TIPS[p].first, /^Start here: /, p);
    assert.ok((TIPS[p].body ?? "").length + TIPS[p].first.length < 320, `${p} tip is short`);
  }
});

test("pages with no description of their own explain themselves in the tip", () => {
  for (const p of ["home", "orders"] as const) assert.ok((TIPS[p].body ?? "").length > 20, p);
  for (const p of ["profit-guard", "cash-flow", "recovery", "stock"] as const) assert.equal(TIPS[p].body, undefined, `${p} says it once`);
});

test("closed tips come from the account and the cookie together", () => {
  assert.deepEqual([...closedTips(["orders"], "stock")].sort(), ["orders", "stock"]);
  assert.deepEqual([...closedTips(undefined, undefined)], []);
  assert.deepEqual([...closedTips("orders", "")], [], "a non-list in the account is ignored");
  assert.deepEqual([...closedTips(["orders", 5, "nope"], "home,bad")].sort(), ["home", "orders"], "unknown names dropped");
});

test("closing a tip keeps the others and has no repeats", () => {
  assert.deepEqual(closeTip(new Set(["stock"]), "home"), ["home", "stock"]);
  assert.deepEqual(closeTip(new Set(["home"]), "home"), ["home"]);
});
