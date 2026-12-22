import { test } from "node:test";
import assert from "node:assert/strict";
import { briefItems, buildBrief, escapeHtml, manilaDays, type BriefData } from "../src/lib/dailyBrief.ts";

const quiet: BriefData = {
  day: "2026-12-21", orders: 0, delivered_sales: 0, estimated_profit: 0, ad_spend: 0, owed: 0, overdue: 0,
  rts_rate_bps: null, finished: 0, missing_cost: 0, losers: [], unpaid_count: 0, unpaid: 0, cod_to_confirm: 0,
  late_to_ship: 0, stock_out: 0, stock_low: 0, to_claim_count: 0, to_claim: 0,
};
const busy: BriefData = {
  ...quiet, orders: "12", delivered_sales: "1520000", estimated_profit: "310000", owed: "675300",
  late_to_ship: 5, to_claim_count: 5, to_claim: "113000", stock_out: 1,
  losers: [{ name: "Lip Tint <Red>", profit: "-4500" }],
};

test("manilaDays: 8 AM Manila is midnight UTC; yesterday is the day before", () => {
  assert.deepEqual(manilaDays(new Date("2026-12-22T00:05:00Z")), { today: "2026-12-22", yesterday: "2026-12-21" });
  assert.deepEqual(manilaDays(new Date("2027-01-01T00:00:00Z")), { today: "2027-01-01", yesterday: "2026-12-31" });
});

test("a quiet day says so and has nothing to watch", () => {
  const b = buildBrief(quiet, "Demo Shop", "https://x.test", "biz");
  assert.equal(b.subject, "Demo Shop: no new orders yesterday");
  assert.equal(b.watch.length, 0);
  assert.match(b.text, /Nothing urgent today/);
});

test("a busy day: headline numbers, two things to watch, links into the business", () => {
  const b = buildBrief(busy, "Demo Shop", "https://x.test/", "biz");
  assert.equal(b.subject, "Demo Shop: 12 orders yesterday, ₱3,100 est. profit");
  assert.match(b.text, /12 new orders, ₱15,200 in delivered sales/);
  assert.match(b.text, /still owe you ₱6,753/);
  assert.equal(b.watch.length, 2);
  assert.equal(b.watch[0].key, "late_ship"); // shipping comes before money
  assert.match(b.text, /https:\/\/x\.test\/b\/biz\/orders/);
  assert.ok(b.more.length >= 1);
});

test("money to claim is added when it is more than the unpaid item", () => {
  assert.ok(briefItems(busy).some((i) => i.key === "claim" && i.title.startsWith("₱1,130")));
  assert.ok(!briefItems({ ...busy, unpaid_count: 5, unpaid: 200000 }).some((i) => i.key === "claim"));
});

test("names are escaped in the HTML", () => {
  assert.equal(escapeHtml(`<a href="x">&'`), "&lt;a href=&quot;x&quot;&gt;&amp;&#39;");
  const b = buildBrief(busy, "Tom & Jerry <Shop>", "https://x.test", "biz");
  assert.ok(b.html.includes("Tom &amp; Jerry &lt;Shop&gt;"));
  assert.ok(!b.html.includes("<Red>"));
});
