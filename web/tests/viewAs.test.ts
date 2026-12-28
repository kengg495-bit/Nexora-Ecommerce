import { test } from "node:test";
import assert from "node:assert/strict";
import { effectiveView, viewCookie, viewValue, VIEWS } from "../src/lib/viewAs.ts";
import { audiencesFor } from "../src/lib/roles.ts";
import { buildNav } from "../src/lib/nav.ts";

const owner = { role: "owner", job: null } as const;

test("the owner can use the business as every other role", () => {
  for (const v of VIEWS) {
    const seen = effectiveView(owner, "b1", viewCookie("b1", v.value));
    assert.equal(viewValue(seen), v.value);
    assert.notEqual(seen.role, "owner");
  }
  assert.deepEqual(effectiveView(owner, "b1", viewCookie("b1", "staff:encoder")), { role: "staff", job: "encoder" });
});

test("a view never raises anyone, and stays in the business it was picked for", () => {
  for (const role of ["admin", "finance", "staff", "viewer", "partner"] as const) {
    for (const v of VIEWS) assert.equal(effectiveView({ role, job: null }, "b1", viewCookie("b1", v.value)).role, role);
  }
  assert.equal(effectiveView(owner, "b2", viewCookie("b1", "viewer")).role, "owner");
  for (const bad of [undefined, "", "b1", "b1~", "b1~owner", "b1~boss", "b1~staff:boss"]) assert.equal(effectiveView(owner, "b1", bad).role, "owner");
});

test("staff views show no money; finance does", () => {
  const nav = (value: string) => {
    const v = effectiveView(owner, "b1", viewCookie("b1", value));
    return buildNav({ base: "/b/b1", ...v }).map((i) => i.key);
  };
  assert.ok(!nav("staff:encoder").includes("recovery") && nav("staff:encoder").includes("encode"));
  assert.ok(!nav("staff:creative").includes("orders"));
  assert.ok(nav("finance").includes("cash-flow") && !nav("finance").includes("activity"));
  assert.deepEqual(audiencesFor("staff"), ["team"]);
  assert.deepEqual(audiencesFor("finance"), ["team", "money"]);
});
