// Unit tests for the sign-up goal. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readGoal, signupNext } from "../src/lib/goals.ts";

test("only known goals are kept", () => {
  assert.equal(readGoal("audit"), "audit");
  assert.equal(readGoal("toString"), null, "no inherited names");
  assert.equal(readGoal("<b>hi</b>"), null);
  assert.equal(readGoal(["audit"]), null);
  assert.equal(readGoal(undefined), null);
});

test("sign-up keeps the goal on the way to onboarding", () => {
  assert.equal(signupNext("audit"), "/onboarding?goal=audit");
  assert.equal(signupNext(null), "/onboarding");
});
