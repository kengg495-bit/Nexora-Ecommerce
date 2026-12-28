import { test } from "node:test";
import assert from "node:assert/strict";
import { sendFailure, sentAlready, waiting, type QueueMessage } from "../src/lib/botQueue.ts";

const now = Date.parse("2026-12-28T10:00:00Z");
let n = 0;
/** `ago`: minutes before now. */
const msg = (direction: "in" | "out", body: string, ago: number, more: Partial<QueueMessage> = {}): QueueMessage =>
  ({ id: `m${n++}`, direction, body, attachments: [], by_ai: false, sent_by: null, bot_done: false, created_at: new Date(now - ago * 60_000).toISOString(), ...more });
const bot = (body: string, ago: number) => msg("out", body, ago, { by_ai: true });

test("several quick messages wait together; answered ones are the chat before", () => {
  const w = waiting([msg("in", "Hm po?", 9, { bot_done: true }), bot("₱599 po", 8), msg("in", "2 po", 2), msg("in", "COD", 1)], now);
  assert.equal(w.text, "2 po\nCOD");
  assert.deepEqual(w.all, [{ from: "buyer", text: "Hm po?" }, { from: "shop", text: "₱599 po" }]);
});

test("a message that came in just before the bot's reply still waits", () => {
  const w = waiting([msg("in", "Hm po?", 9, { bot_done: true }), msg("in", "may COD ba?", 8.1), bot("₱599 po", 8)], now);
  assert.equal(w.text, "may COD ba?");
});

test("what a person already answered, or is over a day old, does not wait", () => {
  assert.equal(waiting([msg("in", "Hm po?", 9), msg("out", "₱599 po", 8)], now).pending.length, 0);
  assert.equal(waiting([msg("in", "Hm po?", 9), msg("out", "₱599 po", 8, { by_ai: true, sent_by: "u1" })], now).pending.length, 0, "an AI draft a person sent");
  assert.equal(waiting([msg("in", "Hm po?", 25 * 60)], now).pending.length, 0);
});

test("a photo without words is seen", () => {
  const w = waiting([msg("in", "", 1, { attachments: [{ type: "image", url: null }] })], now);
  assert.equal(w.text, "");
  assert.equal(w.hasFile, true);
  assert.equal(w.pending.length, 1);
});

test("a stop halfway: the reply is found only when the bot's own message is there", () => {
  assert.equal(sentAlready("Sige po!  Ilan?", [bot("Sige po! Ilan?", 1)])?.body, "Sige po! Ilan?");
  assert.equal(sentAlready("Sige po!", [msg("in", "Sige po!", 1)]), null);
});

test("Meta's answer decides if a reply may be tried again", () => {
  assert.equal(sendFailure(613), "again");
  assert.equal(sendFailure(190), "person");
  assert.equal(sendFailure(null), "unsure", "no clear answer: never send twice");
});
