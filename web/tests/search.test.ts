import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanQuery, matchPages } from "../src/lib/search.ts";

const pages = [
  { href: "/b/x", label: "Profit" },
  { href: "/b/x/orders", label: "Orders", section: "Sell" },
  { href: "/b/x/orders/board", label: "Orders board", section: "Sell" },
  { href: "/b/x/profit-guard", label: "Profit Guard", section: "Money" },
  { href: "/b/x/cash-flow", label: "Cash flow", section: "Money" },
  { href: "/b/x/recovery", label: "Money recovery", section: "Money" },
];

test("cleanQuery drops filter-breaking characters and caps length", () => {
  assert.equal(cleanQuery("  NX-10%01, (x)  "), "NX-10 01 x");
  assert.equal(cleanQuery("a".repeat(80)).length, 60);
  assert.equal(cleanQuery("   "), "");
});

test("matchPages puts names that start with the text first", () => {
  assert.deepEqual(matchPages(pages, "prof").map((p) => p.label), ["Profit", "Profit Guard"]);
  assert.deepEqual(matchPages(pages, "guard").map((p) => p.label), ["Profit Guard"]);
  assert.deepEqual(matchPages(pages, "rec").map((p) => p.label), ["Money recovery"]);
});

test("matchPages needs every word and also matches the section", () => {
  assert.deepEqual(matchPages(pages, "orders board").map((p) => p.label), ["Orders board"]);
  assert.deepEqual(matchPages(pages, "money cash").map((p) => p.label), ["Cash flow"]);
  assert.equal(matchPages(pages, "zzz").length, 0);
  assert.equal(matchPages(pages, "").length, 6);
});
