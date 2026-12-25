// Unit tests for Money recovery: who to claim from, the claim message and the totals. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { claimMessage, claimTo, recoveryTotals, type RecoveryCase } from "../src/lib/profit/recovery.ts";

const base: RecoveryCase = {
  order_id: "o1",
  external_ref: "TEST-001",
  channel: "facebook",
  courier: "J&T",
  tracking_number: "JT7700000001",
  order_date: "2026-11-28",
  customer_name: "Test Buyer",
  kind: "unpaid",
  amount_centavos: 98_000,
  expected_centavos: 98_000,
  settled_centavos: null,
  settled_on: null,
  delivered_on: "2026-12-01",
  claim_status: null,
  claim_amount_centavos: null,
  claim_note: null,
  claim_updated_at: null,
};

test("marketplace orders are claimed from the marketplace, others from the courier", () => {
  assert.equal(claimTo({ channel: "shopee", courier: "J&T" }), "Shopee");
  assert.equal(claimTo({ channel: "tiktok", courier: null }), "TikTok Shop");
  assert.equal(claimTo({ channel: "facebook", courier: "Flash Express" }), "Flash Express");
  assert.equal(claimTo({ channel: "facebook", courier: " " }), "the courier");
});

test("unpaid message names the order, tracking, date and amount", () => {
  const m = claimMessage(base, "Test Shop");
  assert.match(m, /^Hi J&T support,/);
  assert.match(m, /order TEST-001 \(tracking JT7700000001\)/);
  assert.match(m, /December 1, 2026/);
  assert.match(m, /₱980\.00/);
  assert.match(m, /Test Shop$/);
});

test("underpaid message shows what was paid and what it should be", () => {
  const m = claimMessage({ ...base, kind: "underpaid", amount_centavos: 8_000, settled_centavos: 90_000, settled_on: "2026-12-17" }, "Test Shop");
  assert.match(m, /was ₱900\.00, but it should be ₱980\.00/);
  assert.match(m, /difference of ₱80\.00/);
});

test("return messages start with a capital and work without a reference", () => {
  const m = claimMessage({ ...base, kind: "lost_return", external_ref: null, tracking_number: null, amount_centavos: 30_000 }, "Test Shop");
  assert.match(m, /\nThis order was returned to us but the parcel was lost/);
  assert.match(m, /claiming ₱300\.00/);
});

test("totals split to do, filed and won", () => {
  const t = recoveryTotals([
    base,
    { ...base, order_id: "o2", amount_centavos: 8_000, claim_status: "filed" },
    { ...base, order_id: "o3", amount_centavos: 30_000, claim_status: "won", claim_amount_centavos: 25_000 },
    { ...base, order_id: "o4", amount_centavos: 5_000, claim_status: "dismissed" },
  ]);
  assert.deepEqual(t, { toDoCentavos: 98_000, toDoCount: 1, filedCentavos: 8_000, filedCount: 1, wonCentavos: 25_000 });
});

test("claim messages for a fee above the agreed rate and a fee charged twice", () => {
  const over = claimMessage({ ...base, kind: "fee_overcharged", amount_centavos: 3500 }, "Sun Skin");
  assert.match(over, /higher than our agreed rate/);
  assert.match(over, /₱35\.00/);
  const twice = claimMessage({ ...base, kind: "double_fee", amount_centavos: 2500 }, "Sun Skin");
  assert.match(twice, /more than one line/);
  assert.match(twice, /₱25\.00/);
});
