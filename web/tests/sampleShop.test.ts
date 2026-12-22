// Unit tests for the sample shop, using the real sample files. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import Papa from "papaparse";
import { buildRows } from "../src/lib/imports.ts";
import { addDays, latestDate, SAMPLE_FILES, sampleMapping, sampleSkus, shiftDays, shiftRows } from "../src/lib/sampleShop.ts";

function read(file: string) {
  const text = readFileSync(fileURLToPath(new URL(`../public/samples/${file}`, import.meta.url)), "utf8");
  const parsed = Papa.parse<string[]>(text.trim(), { skipEmptyLines: true });
  const [headers, ...rows] = parsed.data;
  return { headers, rows };
}

test("dates move so the newest order is two days before today", () => {
  assert.equal(shiftDays("2026-12-15", "2026-12-22"), 5);
  assert.equal(addDays("2026-12-30", 5), "2027-01-04");
  const o = read("sample-orders.csv");
  const latest = latestDate("orders", o.headers, o.rows)!;
  const moved = shiftRows("orders", o.headers, o.rows, shiftDays(latest, "2027-03-10"));
  assert.equal(latestDate("orders", o.headers, moved), "2027-03-08");
});

test("empty dates stay empty (returned parcels have no payout date)", () => {
  const r = read("sample-courier-remittance.csv");
  const moved = shiftRows("settlement", r.headers, r.rows, 10);
  const i = r.headers.indexOf("Remittance Date");
  assert.equal(moved[0][i], "");
  assert.notEqual(moved[1][i], r.rows[1][i]);
});

test("every sample file reads cleanly with the guessed columns", () => {
  for (const f of SAMPLE_FILES) {
    const { headers, rows } = read(f.file);
    const moved = shiftRows(f.kind, headers, rows, 30);
    const built = buildRows(f.kind, headers, moved, sampleMapping(f.kind, headers, moved), f.options);
    assert.deepEqual(built.errors, [], `${f.file} has no row errors`);
    assert.ok(built.rows.length > 0, `${f.file} has rows`);
  }
});

test("order statuses are understood, including returns", () => {
  const { headers, rows } = read("sample-orders.csv");
  const m = sampleMapping("orders", headers, rows);
  assert.equal(m.statusValues?.["delivered"], "delivered");
  assert.equal(m.statusValues?.["returned"], "returned_to_seller");
});

test("the sample SKUs come from the products file", () => {
  const { headers, rows } = read("sample-products-costs.csv");
  assert.deepEqual(sampleSkus(headers, rows), ["GS-30", "KS-3", "SB-50", "LT-2", "BS-250"]);
});
