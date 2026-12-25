// Unit tests for the export guides and the wrong-file hint. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { exportGuides, suggestKind } from "../src/lib/imports/exportGuides.ts";
import { AD_PLATFORMS, SOURCES, type ImportKind } from "../src/lib/imports/imports.ts";

const headersOf = (file: string) =>
  readFileSync(new URL(`../public/samples/${file}`, import.meta.url), "utf8").replace(/^\uFEFF/, "").split(/\r?\n/)[0].split(",");

const SAMPLE: Record<ImportKind, string[]> = {
  orders: headersOf("sample-orders.csv"),
  settlement: headersOf("sample-courier-remittance.csv"),
  products: headersOf("sample-products-costs.csv"),
  ad_spend: headersOf("sample-meta-ad-spend.csv"),
};

test("every order source and ad platform has a guide with steps", () => {
  for (const s of SOURCES) assert.ok(exportGuides("orders", s.value, "meta")[0].steps.length > 0, s.value);
  for (const p of AD_PLATFORMS) assert.ok(exportGuides("ad_spend", "shopee", p.value)[0].steps.length > 0, p.value);
  assert.ok(exportGuides("settlement", "shopee", "meta").length >= 2, "couriers and marketplaces");
  assert.ok(exportGuides("products", "shopee", "meta")[0].steps.length > 0);
});

test("Facebook, Messenger and Instagram point to the own order sheet", () => {
  for (const s of ["facebook", "instagram", "other"]) assert.match(exportGuides("orders", s, "meta")[0].title, /own order sheet/);
  assert.match(exportGuides("orders", "shopee", "meta")[0].title, /Shopee/);
});

test("a file that fits the chosen kind gets no hint", () => {
  for (const k of Object.keys(SAMPLE) as ImportKind[]) assert.equal(suggestKind(k, SAMPLE[k]), null, k);
});

test("a file of another kind is named", () => {
  assert.equal(suggestKind("orders", SAMPLE.products), "products");
  assert.equal(suggestKind("orders", SAMPLE.settlement), "settlement");
  assert.equal(suggestKind("orders", SAMPLE.ad_spend), "ad_spend");
  assert.equal(suggestKind("ad_spend", SAMPLE.orders), "orders");
});

test("a file that fits nothing gets no hint", () => {
  assert.equal(suggestKind("orders", ["Name", "Address", "Phone"]), null);
});
