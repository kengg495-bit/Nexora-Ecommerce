import { test } from "node:test";
import assert from "node:assert/strict";
import {
  claimsAreOurs, EMPTY_ORDER, groundOrder, missingFrom, orderSummary, orderTotal, readSellerOut, replyCostPesos, sellerTurn, type SellerOrder, type SellerOut,
} from "../src/lib/ai/seller.ts";
import { answerBuyer, EMPTY_INFO, readBotInfo, type BotInfo, type BotMessage } from "../src/lib/shopBot.ts";

const info: BotInfo = { ...EMPTY_INFO, about: "Slim Tea is a herbal drink, one sachet a day.", payment: "COD at GCash po", shipping: "₱80 po Metro Manila" };
const products = [
  { name: "Slim Tea", price_centavos: 59900, in_stock: true },
  { name: "Fit Coffee", price_centavos: 45000, in_stock: null },
  { name: "Old Capsule", price_centavos: 30000, in_stock: false },
];
const full: SellerOrder = { name: "Ana Reyes", phone: "0917 123 4567", address: "12 Rosas St, Brgy Uno, Pasig", payment: "COD", items: [{ product: "Slim Tea", qty: 2 }] };
const typed = "Order po ako ng 2 slim tea, COD\nAna Reyes 0917 123 4567 12 Rosas St, Brgy Uno, Pasig";
const out = (order: SellerOrder, more: Partial<SellerOut> = {}): SellerOut => ({ reply: "Sige po!", handoff: false, confirmed: false, order, ...more });
const buyer = (text: string): BotMessage => ({ from: "buyer", text });
const shop = (text: string): BotMessage => ({ from: "shop", text });

test("keeps an order the buyer really typed", () => {
  const o = groundOrder(full, typed, info, products);
  assert.deepEqual(o, { ...full, phone: "09171234567" });
  assert.deepEqual(missingFrom(o), []);
  assert.equal(orderTotal(o, products), 119800);
});

test("drops every detail the AI made up", () => {
  const o = groundOrder({ name: "Maria Santos", phone: "09998887777", address: "99 Mabini Ave, Cebu City", payment: "GCash", items: [{ product: "Slim Tea", qty: 5 }, { product: "Magic Pill", qty: 1 }, { product: "Old Capsule", qty: 1 }] }, "Order po ng slim tea at old capsule, COD", info, products);
  assert.deepEqual(o, EMPTY_ORDER);
});

test("a payment the shop does not take is not accepted", () => {
  assert.equal(groundOrder({ ...EMPTY_ORDER, payment: "Maya" }, "Maya po bayad ko", info, products).payment, "");
  assert.equal(groundOrder({ ...EMPTY_ORDER, payment: "gcash" }, "gcash na lang po", info, products).payment, "GCash");
});

test("a full sale: talk, summary, then yes", () => {
  const first = sellerTurn({ out: out({ ...EMPTY_ORDER, payment: "COD", items: full.items }), before: EMPTY_ORDER, message: "Order po ako ng 2 slim tea, COD", history: [], info, products });
  assert.equal(first.stage, "talking");
  assert.deepEqual(missingFrom(first.order), ["name", "phone", "address"]);

  const history = [buyer("Order po ako ng 2 slim tea, COD"), shop("Ano po ang name, number at address?")];
  const details = "Ana Reyes 0917 123 4567 12 Rosas St, Brgy Uno, Pasig";
  const second = sellerTurn({ out: out(full, { confirmed: true }), before: first.order, message: details, history, info, products });
  assert.equal(second.stage, "confirm", "the AI cannot confirm for the buyer");
  assert.equal(second.written, "verity");
  assert.match(second.text, /2 x Slim Tea = ₱1,198/);
  assert.match(second.text, /Tama po ba lahat\?$/);

  const after = [...history, buyer(details), shop(second.text)];
  const yes = sellerTurn({ out: out(second.order, { confirmed: true }), before: second.order, message: "opo tama po", history: after, info, products });
  assert.equal(yes.stage, "done");
  for (const no of ["hindi po, mali address", "ok po ba yan?", "sige pero 3 na lang"]) {
    assert.notEqual(sellerTurn({ out: out(second.order, { confirmed: true }), before: second.order, message: no, history: after, info, products }).stage, "done", no);
  }
});

test("a changed quantity gets a new summary", () => {
  const before = groundOrder(full, typed, info, products);
  const t = sellerTurn({ out: out({ ...full, items: [{ product: "Slim Tea", qty: 3 }] }, { confirmed: true }), before, message: "gawin nyo pong 3", history: [buyer(typed), shop(orderSummary(before, info, products, true))], info, products });
  assert.equal(t.stage, "confirm");
  assert.match(t.text, /3 x Slim Tea = ₱1,797/);
});

test("an AI reply that is not usable is not used", () => {
  assert.equal(readSellerOut("sorry"), null);
  assert.deepEqual(readSellerOut('{"reply":"Hi po","order":{"items":[{"product":"Slim Tea","qty":-1}]}}'), { reply: "Hi po", handoff: false, confirmed: false, order: EMPTY_ORDER });
});

test("no health or result claim the shop did not write", () => {
  for (const bad of ["Papayat po kayo agad!", "Safe po ito", "Mawawala ang 5 kilos", "FDA approved po", "Garantisado po", "Walang side effects"]) {
    assert.equal(claimsAreOurs(bad, info, products), false, bad);
  }
  assert.equal(claimsAreOurs("Herbal drink po ito, isang sachet a day.", info, products), true);
  assert.equal(claimsAreOurs("FDA registered po", { ...info, about: "FDA registered" }, products), true);
});

test("health questions go to a person, or get the shop's own answer", () => {
  const ask = (message: string, i = info) => answerBuyer({ message, history: [], info: i, products, handoff: [] });
  for (const m of ["pwede po ba sa buntis?", "may side effects po ba?", "may maintenance po ako sa high blood"]) assert.equal(ask(m).by, "person", m);
  const own = ask("pwede po ba sa buntis?", { ...info, faqs: [{ ask: "buntis, pregnant", answer: "Hindi po para sa buntis." }] });
  assert.deepEqual(own, { by: "rules", text: "Hindi po para sa buntis.", fixed: true });
});

test("saved settings and cost", () => {
  assert.equal(readBotInfo({ style: "saver" }).style, "saver");
  assert.equal(readBotInfo({ style: "x" }).style, "ai");
  assert.equal(replyCostPesos({ input_tokens: 1_000_000, output_tokens: 0 }).toFixed(2), "19.20");
});
