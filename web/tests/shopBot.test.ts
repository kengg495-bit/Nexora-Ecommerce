// Unit tests for Verity Bot, the part that answers buyers without AI. Fake shop only. Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { amountsAreReal, answerBuyer, botFacts, readBotInfo, type BotInfo, type BotMessage, type BotProduct } from "../src/lib/shopBot.ts";

const products: BotProduct[] = [
  { name: "Glow Serum 30ml", price_centavos: 59900, in_stock: true },
  { name: "Glow Soap", price_centavos: 12000, in_stock: false },
  { name: "Lip Tint Red", price_centavos: 25000, in_stock: true },
  { name: "Lip Tint Pink", price_centavos: 25000, in_stock: null },
  { name: "Aloe Gel", price_centavos: null, in_stock: true },
  { name: "Night Cream", price_centavos: 89950, in_stock: true },
];
const info: BotInfo = {
  about: "", style: "saver",
  payment: "COD at GCash po.", shipping: "₱80 po Metro Manila.", delivery: "2 to 3 days po.", location: "",
  faqs: [{ ask: "legit, authentic, fda approved", answer: "Yes po, FDA notified." }],
};
const handoff = ["refunds", "complaints", "legal", "threats"];
const ask = (message: string, over: Partial<{ history: BotMessage[]; info: BotInfo; products: BotProduct[]; handoff: string[] }> = {}) =>
  answerBuyer({ message, history: [], info, products, handoff, ...over });
const rules = (message: string, over = {}) => {
  const r = ask(message, over);
  assert.equal(r.by, "rules", `${message} -> ${JSON.stringify(r)}`);
  return r.by === "rules" ? r.text : "";
};

test("price and stock come from the product list", () => {
  for (const m of ["Magkano po yung glow serum?", "hm serum", "HM PO GLOW SERUM 30ML", "how much is the serum?", "glow serum po", "magkano po ang mga serums nyo"]) assert.match(rules(m), /Glow Serum 30ml: ₱599\./, m);
  assert.match(rules("magkano night cream"), /₱899\.5/);
  assert.match(rules("available pa po ba serum?"), /Available pa po/);
  assert.match(rules("magkano glow soap"), /₱120\. Out of stock po ngayon\.$/);
  assert.match(rules("how much is the serum?"), /Would you like to order\?/);
});

test("several products with the same words are all listed", () => {
  const t = rules("magkano lip tint");
  assert.match(t, /Lip Tint Red: ₱250/);
  assert.match(t, /Lip Tint Pink: ₱250/);
});

test("no product named: the one they were talking about, else it asks which", () => {
  assert.match(rules("magkano po?"), /Alin pong product/);
  assert.match(rules("magkano po?", { history: [{ from: "buyer", text: "may glow serum po kayo?" }, { from: "shop", text: "Meron po." }] }), /Glow Serum 30ml: ₱599/);
  assert.match(rules("hm po", { products: products.slice(0, 1) }), /₱599/);
});

test("the shop's own answers are sent word for word", () => {
  assert.equal(rules("may cod po ba"), info.payment);
  for (const m of ["Available po ba ang COD?", "cod or gcash?", "do you accept gcash"]) assert.equal(rules(m), info.payment, m);
  assert.equal(rules("magkano po shipping fee"), info.shipping);
  assert.equal(rules("ilang araw po ang delivery?"), info.delivery);
  assert.equal(rules("legit po ba kayo?"), "Yes po, FDA notified.");
  assert.equal(rules("Hi! magkano sf at may cod ba"), `Hello po!\n${info.payment}\n${info.shipping}`);
});

test("ordering asks for the buyer's details, but never for something out of stock", () => {
  assert.match(rules("pa order po ng glow serum"), /₱599[\s\S]*buong pangalan/);
  assert.doesNotMatch(rules("order po ako glow soap"), /buong pangalan/);
  assert.match(rules("paano po umorder"), /buong pangalan/);
});

test("greetings and thanks", () => {
  assert.match(rules("Good morning po!"), /maitutulong/);
  assert.match(rules("Hello"), /Hello/);
  for (const m of ["salamat po", "thank you po sa order"]) assert.match(rules(m), /Salamat din/, m);
});

test("anything it does not fully understand goes to the AI, never a half answer", () => {
  for (const m of [
    "magkano po pag 3 serum", "ano po ang glow serum", "maganda po ba yung serum", "may cod po ba sa cebu", "wala po bang cod",
    "magkano serum at lip tint", "saan po magbabayad", "ok po", "order ko po 2 serum Juan Test 09180000000", "oo", "👍", "你好", "magkano po shipping sa davao",
    "ayaw ko ng cod", "magkano bayad", "can i have the serum for 500", "magkano dati ang serum", "may discount po ba",
  ]) assert.equal(ask(m).by, "ai", m);
  assert.equal(ask("load gcash", { products: [{ name: "GCash Load", price_centavos: 10000, in_stock: true }] }).by, "ai");
});

test("sensitive topics and the buyer's own order always go to a person", () => {
  for (const m of [
    "nasaan na po order ko", "wala pa po yung parcel ko", "tracking number po", "refund po", "sira po dumating", "scam kayo", "irereport ko kayo sa DTI",
    "pwede makausap ang tao", "Where is my order?", "kailan po darating order ko", "legit ba kayo o scam",
  ]) assert.equal(ask(m).by, "person", m);
  assert.equal(ask("may discount po ba", { handoff: ["discounts"] }).by, "person");
  assert.notEqual(ask("refund po", { handoff: [] }).by, "person", "only the topics the owner chose");
});

test("a missing answer is passed on and the owner is told what to add", () => {
  for (const [m, word] of [["saan po location nyo", /where your shop is/], ["magkano aloe gel", /price of Aloe Gel/], ["available po ba lip tint pink", /stock count/]] as const) {
    const r = ask(m);
    assert.ok(r.by === "person" && word.test(r.missing?.join() ?? ""), m);
  }
  assert.equal(ask("magkano po", { products: [] }).by, "person");
});

test("saved answers are cleaned", () => {
  assert.deepEqual(readBotInfo(null), { about: "", style: "ai", payment: "", shipping: "", delivery: "", location: "", faqs: [] });
  const r = readBotInfo({ payment: " COD ", shipping: 5, faqs: [{ ask: " , ", answer: "x" }, { ask: "a", answer: "" }, null, { ask: "legit", answer: "Yes" }] });
  assert.equal(r.payment, "COD");
  assert.equal(r.shipping, "");
  assert.deepEqual(r.faqs, [{ ask: "legit", answer: "Yes" }]);
});

test("the AI sees the matching products first and only a few", () => {
  const many = Array.from({ length: 50 }, (_, i): BotProduct => ({ name: `Item ${i + 10}`, price_centavos: 100, in_stock: null }));
  const facts = botFacts({ message: "pwede ba sa buntis ang serum", history: [], info, products: [...many, ...products] }, 5);
  assert.match(facts, /Products and prices:\n- Glow Serum 30ml: ₱599/);
  assert.match(facts, /51 more products are not shown/);
  assert.match(facts, /Shipping fee: ₱80/);
});

test("an amount the shop never gave is caught", () => {
  for (const t of ["₱599 po", "₱1,198 po para sa 2", "80 pesos shipping", "2 to 3 days po"]) assert.ok(amountsAreReal(t, "magkano serum", info, products), t);
  for (const t of ["₱500 na lang po", "P 50 shipping", "100 pesos off", "₱250 po yung serum"]) assert.ok(!amountsAreReal(t, "magkano serum", info, products), t);
});

// Found in review: each of these once got a wrong answer.
test("already ordered or paid: a person, never a sales answer", () => {
  const full = { info: { ...info, location: "Makati po." } };
  for (const m of [
    "bayad na po ako", "bayad na po ako kailan delivery", "where na po", "san na po", "saan na po ba", "saan na po serum ko", "kailan po darating", "kelan po dating",
    "nagship na po ba", "nagdeliver na po ba", "delivery na po ba", "kailan po ship serum ko", "order ko po kailan", "yung order ko po", "may order po ako", "i have order",
    "cancel po", "pacancel", "hindi ko pa natatanggap order ko", "di ko pa nakukuha order ko", "wala pa po hanggang ngayon", "nasaan na po", "nasaan serum ko", "where is my serum", "maya na po",
  ]) assert.equal(ask(m, full).by, "person", m);
  for (const m of ["where is it", "thanks for the delivery", "kailan po available glow soap", "kelan meron", "how long is the serum", "kailan po"]) assert.equal(ask(m, full).by, "ai", m);
  assert.equal(rules("nasaan po kayo", full).length > 0, true);
});

test("complaints, refunds and threats in everyday words reach a person", () => {
  for (const m of [
    "nasira po yung serum", "sirang serum", "nasira ang item", "may damage", "expired po serum", "walang laman", "nagka rashes ako sa serum", "nascam ako", "scammers kayo",
    "budol kayo", "bogus kayo", "irerefund nyo po ba", "rerefund", "refunded", "pabalik po ng pera", "give my money back", "kinasuhan", "report ko kayo", "papatay ko kayo",
  ]) assert.equal(ask(m).by, "person", m);
  for (const m of ["discounted po ba", "diskwento po", "promos", "wholesaler", "for resale"]) assert.equal(ask(m, { handoff: ["discounts", "bulk"] }).by, "person", m);
  const odd: BotProduct[] = [{ name: "Fake Nails", price_centavos: 9900, in_stock: true }, { name: "Human Hair Wig", price_centavos: 150000, in_stock: true }];
  assert.match(rules("magkano fake nails", { products: odd }), /₱99/);
  assert.equal(ask("fake po ba yan", { products: odd }).by, "person");
});

test("an older product is never quoted after the subject may have changed", () => {
  const buyer = (...t: string[]): BotMessage[] => t.map((text) => ({ from: "buyer", text }));
  for (const [h, m] of [
    [buyer("magkano serum", "may collagen ba kayo"), "magkano po"], [buyer("magkano serum", "magkano gluta"), "magkano"], [buyer("ayoko ng serum"), "order po"],
    [[...buyer("magkano glow soap"), { from: "shop", text: "Out of stock po, pero meron po kaming Night Cream" }], "magkano po"],
  ] as [BotMessage[], string][]) assert.equal(ask(m, { history: h }).by, "ai", h[h.length - 1].text);
  assert.match(rules("magkano po", { history: buyer("magkano serum", "may cod po ba") }), /Glow Serum/);
});

test("words shared by a question, a number and a product name are not guessed", () => {
  const box: BotProduct[] = [{ name: "Original Glazed Box", price_centavos: 40000, in_stock: true }, { name: "Choco Glazed Box", price_centavos: 50000, in_stock: true }];
  const original = { ...info, faqs: [{ ask: "original", answer: "Original po lahat." }] };
  assert.equal(ask("magkano original glazed box", { products: box, info: original }).by, "ai");
  assert.equal(rules("original po ba", { products: box, info: original }), "Original po lahat.");
  const soap: BotProduct[] = [{ name: "Soap", price_centavos: 5000, in_stock: true }, { name: "Soap Bundle of 3", price_centavos: 13000, in_stock: true }];
  assert.equal(ask("magkano 3 soap", { products: soap }).by, "ai");
  assert.equal(rules("may bayad po ba shipping"), info.shipping);
  assert.match(rules("salamat po sa serum"), /^Salamat din po!$/);
});

test("made-up or mismatched amounts and deals are caught", () => {
  for (const [t, chat] of [
    ["500 lang po", "magkano serum"], ["500 piso", "serum"], ["five hundred pesos", "serum"], ["limang daang piso", "serum"], ["Php. 500 po", "magkano serum"], ["₱599k", "serum"],
    ["₱2 po", "serum"], ["₱3 off", "serum"], ["₱599 po yung Night Cream", "glow serum"], ["₱899.50 po ang Glow Serum", "night cream"], ["₱250 po yung Aloe Gel", "lip tint"],
    ["₱120 po ang serum", "glow"], ["₱599 na lang po para sa 3 serum", "serum"], ["50% off", "serum"], ["Free shipping po", "serum"], ["Glow Soap ₱599 at Glow Serum ₱120", "glow"],
  ]) assert.ok(!amountsAreReal(t, chat, info, products), t);
  for (const [t, chat] of [
    ["Glow Serum 30ml po ay ₱599. ₱1,797 po para sa 3.", "3 serum"], ["Glow Serum ₱599 at Glow Soap ₱120", "glow"], ["Php. 599 po", "serum"], ["2 to 3 days po, ₱80 ang shipping", "sf"],
    ["Hi po! Available po ang Glow Serum, ₱599 each. Ilang piraso po?", "serum"], ["Feel free to ask po!", "hi"], ["Sige po, 09180000000 po ang number ninyo?", "09180000000"],
  ]) assert.ok(amountsAreReal(t, chat, info, products), t);
});

test("an order that ends with thank you is still an order", () => {
  for (const m of ["sige po order po ako ng serum salamat", "pa order po ng serum, thank you", "hi order po serum thanks", "order po ako salamat po", "mine po lip tint red ty"]) assert.match(rules(m), /buong pangalan|full name/, m);
  assert.match(rules("glow serum po, thank you"), /₱599/);
  assert.match(rules("may cod po ba? salamat"), /COD at GCash/);
  for (const m of ["bumili ako ng serum", "salamat sa inyo, order po ng serum"]) assert.equal(ask(m).by, "ai", m);
});

test("a short name from the shop also changes the subject", () => {
  const talk = (shop: string, ...more: BotMessage[]): BotMessage[] => [{ from: "buyer", text: "magkano serum" }, { from: "shop", text: shop }, ...more];
  for (const [h, m] of [
    [talk("Wala na po, cream na lang po"), "order po"], [talk("599 po. Meron din po kaming lip tint"), "magkano po"], [talk("599 po. Meron din po kaming tint na red"), "magkano po"],
    [talk("₱599 po", { from: "buyer", text: "may sf po ba?" }, { from: "shop", text: "Meron po" }), "magkano po"], [talk("Salamat po, order received!"), "order ko po"],
  ] as [BotMessage[], string][]) assert.equal(ask(m, { history: h }).by, "ai", h[1].text);
  assert.match(rules("order po", { history: talk(rules("magkano serum")) }), /Glow Serum 30ml: ₱599[\s\S]*buong pangalan/);
  assert.equal(ask("magkano 3 coffee", { products: [{ name: "Coffee 3 in 1", price_centavos: 1000, in_stock: true }] }).by, "ai");
});

test("a shipping fee, a day count or a swapped price is not a product's price", () => {
  for (const t of ["₱80 po ang Glow Serum", "80 po ang Glow Serum", "₱1,198 po ang Glow Serum, 2 to 3 days", "Glow Serum po 19 lang", "Glow Serum ay ₱899.50 tapos Night Cream ay ₱599", "Buy 1 take 1 po"]) {
    assert.ok(!amountsAreReal(t, "serum", info, products), t);
  }
  assert.ok(!amountsAreReal("₱1,198 po", "serum, deliver 2 days", info, products));
  assert.ok(amountsAreReal("₱599 po ang Glow Serum, plus ₱80 shipping fee", "serum", info, products));
});

// Found on the live site.
test("asking for the whole list shows the products and prices", () => {
  for (const m of ["Hi po, magkano po ang mga products nyo?", "ano po mga products nyo", "ano po paninda nyo", "pwede po pa list ng price", "ano po available", "anong items po meron", "what do you sell", "how much are your products", "magkano po lahat ng items"]) {
    const t = rules(m);
    assert.match(t, /Glow Serum 30ml: ₱599/, m);
    assert.match(t, /Glow Soap: ₱120 \(out of stock\)/, m);
    assert.match(t, /Aloe Gel\n/, m);
  }
  const many = Array.from({ length: 40 }, (_, i): BotProduct => ({ name: `Bag No${i}`, price_centavos: 10000, in_stock: null }));
  assert.equal(rules("ano po products nyo", { products: many }).split("\n").length, 12);
  for (const m of ["available pa po ba yung item", "is this item available", "magkano po lahat", "ano po laman ng products nyo", "pa send po ng item", "available po ba lahat ng items"]) assert.equal(ask(m).by, "ai", m);
  assert.equal(ask("magkano po lahat ng items", { history: [{ from: "buyer", text: "order po serum" }] }).by, "ai", "their own total");
  assert.equal(ask("magkano po mga items", { history: [{ from: "buyer", text: "order po serum" }] }).by, "ai", "their own total");
  rules("magkano po lahat ng products nyo", { history: [{ from: "buyer", text: "hi" }] });
  assert.equal(ask("ano po products nyo", { products: [] }).by, "person");
  assert.match(rules("magkano po", { products: products.slice(0, 3), history: [{ from: "buyer", text: "ano po products nyo" }] }), /₱599/);
});

test("a number inside a product's name is not an amount", () => {
  const shop: BotProduct[] = [{ name: "Sunblock SPF50", price_centavos: 39900, in_stock: true }, { name: "Kojic Soap 3-pack", price_centavos: 24900, in_stock: true }];
  for (const t of ["Sunblock SPF50 - ₱399\nKojic Soap 3-pack - ₱249", "Meron po: Sunblock SPF50 (₱399), Kojic Soap 3-pack (₱249). Alin po?"]) assert.ok(amountsAreReal(t, "", info, shop), t);
  for (const t of ["Sunblock SPF50 - ₱350", "Sunblock SPF50 350 lang po", "Shipping SF120 po", "Kojic Soap po500"]) assert.ok(!amountsAreReal(t, "", info, shop), t);
});
