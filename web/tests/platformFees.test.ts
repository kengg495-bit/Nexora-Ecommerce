// Unit tests for platform fee defaults and form parsing. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_FEES, estimateFee, isDefault, parseFeePercent, parseOrderFee } from "../src/lib/profit/platformFees.ts";

test("percent input becomes basis points", () => {
  assert.equal(parseFeePercent("12.74"), 1274);
  assert.equal(parseFeePercent("8.94%"), 894);
  assert.equal(parseFeePercent("0"), 0);
  assert.equal(parseFeePercent("7.5"), 750);
});

test("bad or too-high percents are refused", () => {
  assert.equal(parseFeePercent("abc"), null);
  assert.equal(parseFeePercent("-1"), null);
  assert.equal(parseFeePercent("50.01"), null);
  assert.equal(parseFeePercent("1.234"), null);
});

test("per-order fee in pesos becomes centavos", () => {
  assert.equal(parseOrderFee("5"), 500);
  assert.equal(parseOrderFee("₱5.50"), 550);
  assert.equal(parseOrderFee("0"), 0);
  assert.equal(parseOrderFee("1001"), null);
  assert.equal(parseOrderFee("five"), null);
});

test("estimate matches the database rule", () => {
  // TikTok default on a ₱500 order: 44.70 + 5.00 (same as supabase/tests/09)
  assert.equal(estimateFee(50000, DEFAULT_FEES.tiktok_fee_bps, DEFAULT_FEES.tiktok_order_fee_centavos), 4970);
  assert.equal(estimateFee(50000, DEFAULT_FEES.shopee_fee_bps, DEFAULT_FEES.shopee_order_fee_centavos), 6870);
  assert.equal(estimateFee(-100, 1000, 0), 0);
});

test("defaults are recognised", () => {
  assert.equal(isDefault(DEFAULT_FEES), true);
  assert.equal(isDefault({ ...DEFAULT_FEES, tiktok_fee_bps: 224 }), false);
});
