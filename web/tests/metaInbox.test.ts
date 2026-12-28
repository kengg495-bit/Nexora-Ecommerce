import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { neverSaves, parseWebhook, replyWindow, verifyChallenge, verifySignature } from "../src/lib/meta/webhook.ts";
import { decryptToken, encryptToken } from "../src/lib/meta/tokens.ts";
import { buyerText, conversationText, responderFacts, responderSystem } from "../src/lib/ai/chatResponder.ts";

const sign = (body: string, secret: string) => "sha256=" + createHmac("sha256", secret).update(body).digest("hex");

test("signature: only Meta's exact body and secret pass", () => {
  const body = JSON.stringify({ object: "page", entry: [] });
  assert.equal(verifySignature(body, sign(body, "s3cret"), "s3cret"), true);
  assert.equal(verifySignature(body + " ", sign(body, "s3cret"), "s3cret"), false);
  assert.equal(verifySignature(body, sign(body, "other"), "s3cret"), false);
  assert.equal(verifySignature(body, null, "s3cret"), false);
  assert.equal(verifySignature(body, "sha256=zz", "s3cret"), false);
  assert.equal(verifySignature(body, sign(body, ""), ""), false, "no secret set: nothing passes");
});

test("challenge: answered only with the right verify token", () => {
  const p = new URLSearchParams({ "hub.mode": "subscribe", "hub.verify_token": "tok", "hub.challenge": "123" });
  assert.equal(verifyChallenge(p, "tok"), "123");
  assert.equal(verifyChallenge(p, "nope"), null);
  assert.equal(verifyChallenge(p, ""), null);
});

test("parse: Messenger message, photo, echo, postback; reads skipped", () => {
  const events = parseWebhook({
    object: "page",
    entry: [{
      id: "PAGE1",
      messaging: [
        { sender: { id: "B1" }, recipient: { id: "PAGE1" }, timestamp: 1_800_000_000_000, message: { mid: "m1", text: "Hm po?" } },
        { sender: { id: "B1" }, recipient: { id: "PAGE1" }, timestamp: 1_800_000_000_100, message: { mid: "m2", attachments: [{ type: "image", payload: { url: "https://cdn.example/x.jpg" } }] } },
        { sender: { id: "PAGE1" }, recipient: { id: "B1" }, timestamp: 1_800_000_000_200, message: { mid: "m3", text: "₱599 po", is_echo: true } },
        { sender: { id: "B2" }, recipient: { id: "PAGE1" }, timestamp: 1_800_000_000_300, postback: { mid: "p1", title: "Order now" } },
        { sender: { id: "B1" }, recipient: { id: "PAGE1" }, read: { watermark: 1 } },
      ],
    }],
  });
  assert.equal(events.length, 4);
  assert.deepEqual(events.map((e) => [e.customerId, e.direction, e.externalId]), [["B1", "in", "m1"], ["B1", "in", "m2"], ["B1", "out", "m3"], ["B2", "in", "p1"]]);
  assert.equal(events[0].platform, "facebook");
  assert.equal(events[1].attachments[0].url, "https://cdn.example/x.jpg");
  assert.equal(events[3].text, "Order now");
});

test("parse: Instagram and unknown objects", () => {
  const ig = parseWebhook({ object: "instagram", entry: [{ id: "IG1", messaging: [{ sender: { id: "U1" }, recipient: { id: "IG1" }, timestamp: 1, message: { mid: "i1", text: "hi" } }] }] });
  assert.equal(ig[0].platform, "instagram");
  assert.equal(ig[0].accountId, "IG1");
  assert.deepEqual(parseWebhook({ object: "whatsapp_business_account", entry: [] }), []);
  assert.deepEqual(parseWebhook(null), []);
  const unsafe = parseWebhook({ object: "page", entry: [{ id: "P", messaging: [{ sender: { id: "B" }, recipient: { id: "P" }, message: { mid: "x", attachments: [{ type: "image", payload: { url: "javascript:alert(1)" } }] } }] }] });
  assert.equal(unsafe[0].attachments[0].url, null, "only https links are kept");
});

test("reply window: 24 hours from the buyer's last message", () => {
  const now = new Date("2026-12-24T12:00:00Z");
  assert.equal(replyWindow(null, now).open, false);
  assert.equal(replyWindow("2026-12-24T10:00:00Z", now).label, "22h left to reply");
  assert.equal(replyWindow("2026-12-23T12:30:00Z", now).label, "30 min left to reply");
  assert.equal(replyWindow("2026-12-23T11:00:00Z", now).open, false);
});

test("tokens: encrypted, readable only with the same key", () => {
  const key = "a".repeat(64);
  const c = encryptToken("EAAG-page-token", key);
  assert.ok(c.startsWith("v1.") && !c.includes("EAAG"));
  assert.equal(decryptToken(c, key), "EAAG-page-token");
  assert.notEqual(encryptToken("same", key), encryptToken("same", key), "a new IV every time");
  assert.throws(() => decryptToken(c, "b".repeat(64)));
  assert.throws(() => encryptToken("x", "short"));
});

test("chat responder: facts only, buyer words for encoding", () => {
  const sys = responderSystem({ shop: "Sun Skin", handoff: ["Refunds and returns"] });
  assert.match(sys, /Verity Chat Responder/);
  assert.match(sys, /Never invent a price/);
  const facts = responderFacts([{ name: "Glow Serum", price_centavos: 59900, in_stock: true }, { name: "Lip Tint", price_centavos: null, in_stock: false }]);
  assert.match(facts, /Glow Serum: ₱599/);
  assert.match(facts, /Lip Tint: price not set, out of stock/);
  const msgs = [
    { direction: "in" as const, body: "Hm po Glow Serum?" },
    { direction: "out" as const, body: "₱599 po" },
    { direction: "in" as const, body: "Ana Test 0917 555 2001, Antipolo", attachments: [] },
  ];
  assert.equal(conversationText(msgs), "Buyer: Hm po Glow Serum?\nShop: ₱599 po\nBuyer: Ana Test 0917 555 2001, Antipolo");
  assert.equal(buyerText(msgs), "Hm po Glow Serum?\nAna Test 0917 555 2001, Antipolo");
});

test("saving: bad data is skipped, any other failure makes Meta send again", () => {
  assert.equal(neverSaves("22P05"), true);
  assert.equal(neverSaves("23514"), true);
  assert.equal(neverSaves("PGRST102"), true);
  for (const code of ["", undefined, "42501", "40P01", "57014", "PGRST002"]) assert.equal(neverSaves(code), false, String(code));
});

test("parse: text the database cannot hold is cleaned", () => {
  const read = (text: string) => parseWebhook({ object: "page", entry: [{ id: "P", messaging: [{ sender: { id: "B" }, recipient: { id: "P" }, timestamp: 1, message: { mid: "m", text } }] }] })[0].text;
  assert.equal(read("a\0b"), "ab");
  assert.equal(read("x".repeat(3999) + "😀"), "x".repeat(3999));
  assert.equal(read("hi \ud83d po 😀"), "hi  po 😀");
  const [e] = parseWebhook({ object: "page", entry: [{ id: "P", messaging: [{ sender: { id: "B" }, recipient: { id: "P" }, timestamp: 1e300, message: { mid: "m", text: "hi" } }] }] });
  assert.ok(e.at.getTime() > 0, "a broken time becomes now");
});
