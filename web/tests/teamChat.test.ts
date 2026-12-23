import { test } from "node:test";
import assert from "node:assert/strict";
import {
  courierIn, factsReply, intentOf, looksLikeOrderChat, mentionedAgent, moneyBlockedReply, orderRefIn, routeMessage, sameCourier,
} from "../src/lib/ai/teamChat.ts";

test("the helper that owns the topic answers", () => {
  assert.deepEqual(routeMessage("Anong ganap today?"), { agent: "ask_verity", intent: "summary", audience: "team", mentioned: false });
  assert.equal(routeMessage("Ilang order ang pending?").intent, "orders");
  assert.equal(routeMessage("May ubos na ba sa stock?").intent, "stock");
  assert.equal(routeMessage("Magkano kinita natin this week?").agent, "fee_watcher");
  assert.equal(routeMessage("May utang pa ba ang J&T?").agent, "money_recovery");
  assert.equal(routeMessage("singilin mo ang Flash").intent, "claim");
  assert.equal(routeMessage("confirm message for order 1043").agent, "cod_risk");
  assert.equal(routeMessage("Hi po! Order ko po 2 Glow Serum\nLia Cruz 0917 123 4567\n12 Mabini St").agent, "order_encoder");
});

test("money topics are hidden from roles that cannot see money", () => {
  for (const t of ["Magkano profit?", "May utang pa ba ang J&T?", "claim J&T"]) assert.equal(routeMessage(t).audience, "money", t);
  for (const t of ["Anong ganap?", "Ilang order ang pending?", "Ubos na ba ang serum?"]) assert.equal(routeMessage(t).audience, "team", t);
  assert.match(moneyBlockedReply("fee_watcher"), /Only the owner, an admin or finance/);
});

test("@mentions pick the helper", () => {
  assert.equal(mentionedAgent("@Recovery check J&T"), "money_recovery");
  assert.equal(mentionedAgent("@encoder hi"), "order_encoder");
  assert.equal(mentionedAgent("no mention"), null);
  const r = routeMessage("@Recovery anong ganap?");
  assert.equal(r.agent, "money_recovery");
  assert.equal(r.intent, "recovery");
  assert.equal(r.audience, "money");
  assert.equal(routeMessage("@Verity hello").intent, "summary");
  assert.equal(routeMessage("@Profit kamusta").agent, "fee_watcher");
});

test("a pasted buyer chat is an order to encode; a plain question is not", () => {
  assert.ok(looksLikeOrderChat("Order ko po 1 Lip Tint\n+63 917 555 1234\nQuezon City"));
  assert.ok(!looksLikeOrderChat("Ilang order today? 09171234567"));
  assert.equal(intentOf("Pa-encode nito"), "encode");
});

test("order numbers and couriers are found in a message", () => {
  assert.equal(orderRefIn("confirm message for order 1043"), "1043");
  assert.equal(orderRefIn("confirm #SHP-88"), "SHP-88");
  assert.equal(orderRefIn("confirm order ko po"), null);
  assert.equal(courierIn("singilin mo ang J&T"), "J&T");
  assert.equal(courierIn("claim ninja van"), "Ninja Van");
  assert.equal(courierIn("hello"), null);
  assert.ok(sameCourier("J&T", "J&T Express", "facebook"));
  assert.ok(sameCourier("Shopee", null, "shopee"));
  assert.ok(!sameCourier("Flash", "LBC", "facebook"));
});

test("without AI the helper still answers with the facts", () => {
  assert.match(factsReply("ask_verity", { "Pending": 3, "Empty": "" }), /Verity AI here[\s\S]*- Pending: 3/);
  assert.ok(!factsReply("ask_verity", { "Pending": 3, "Empty": "" }).includes("Empty"));
  assert.match(factsReply("cod_risk", {}), /nothing to report/);
});
