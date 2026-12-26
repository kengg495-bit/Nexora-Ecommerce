import { test } from "node:test";
import assert from "node:assert/strict";
import {
  speaksForVerity, yesTurn, stageOf, isYes, withoutDetails, claimsAreOurs, EMPTY_ORDER, groundOrder, missingFrom, orderSummary, orderTotal, readSellerOut, replyCostPesos, sellerTurn, type SellerOrder, type SellerOut,
} from "../src/lib/ai/seller.ts";
import { amountsAreReal, answerBuyer, answerParts, EMPTY_INFO, readBotInfo, type BotInfo, type BotMessage } from "../src/lib/shopBot.ts";

const info: BotInfo = { ...EMPTY_INFO, about: "Slim Tea is a herbal drink, one sachet a day.", payment: "COD at GCash po", shipping: "₱80 po Metro Manila" };
const products = [
  { name: "Slim Tea", price_centavos: 59900, in_stock: true },
  { name: "Fit Coffee", price_centavos: 45000, in_stock: null },
  { name: "Old Capsule", price_centavos: 30000, in_stock: false },
];
const full: SellerOrder = { name: "Ana Reyes", phone: "0917 123 4567", address: "12 Rosas St, Brgy Uno, Pasig", payment: "COD", items: [{ product: "Slim Tea", qty: 2 }] };
const typed = "Order po ako ng 2 slim tea, COD\nAna Reyes 0917 123 4567 12 Rosas St, Brgy Uno, Pasig";
const out = (order: SellerOrder, more: Partial<SellerOut> = {}): SellerOut => ({ reply: "Sige po!", handoff: false, order, ...more });
const buyer = (text: string): BotMessage => ({ from: "buyer", text });
const shop = (text: string): BotMessage => ({ from: "shop", text });

test("keeps an order the buyer really typed", () => {
  const o = groundOrder(full, [buyer(typed)], info, products);
  assert.deepEqual(o, { ...full, phone: "09171234567" });
  assert.deepEqual(missingFrom(o), []);
  assert.equal(orderTotal(o, products), 119800);
});

test("drops every detail the AI made up", () => {
  const o = groundOrder({ name: "Maria Santos", phone: "09998887777", address: "99 Mabini Ave, Cebu City", payment: "GCash", items: [{ product: "Slim Tea", qty: 5 }, { product: "Magic Pill", qty: 1 }, { product: "Old Capsule", qty: 1 }] }, [buyer("Order po ng slim tea at old capsule, COD")], info, products);
  assert.deepEqual(o, EMPTY_ORDER);
});

test("a payment the shop does not take is not accepted", () => {
  assert.equal(groundOrder({ ...EMPTY_ORDER, payment: "Maya" }, [buyer("Maya po bayad ko")], info, products).payment, "");
  assert.equal(groundOrder({ ...EMPTY_ORDER, payment: "gcash" }, [buyer("gcash na lang po")], info, products).payment, "GCash");
});

test("a full sale: talk, summary, then yes", () => {
  const first = sellerTurn({ out: out({ ...EMPTY_ORDER, payment: "COD", items: full.items }), before: EMPTY_ORDER, message: "Order po ako ng 2 slim tea, COD", history: [], info, products });
  assert.equal(first.stage, "talking");
  assert.deepEqual(missingFrom(first.order), ["name", "phone", "address"]);

  const history = [buyer("Order po ako ng 2 slim tea, COD"), shop("Ano po ang name, number at address?")];
  const details = "Ana Reyes 0917 123 4567 12 Rosas St, Brgy Uno, Pasig";
  const second = sellerTurn({ out: out(full), before: first.order, message: details, history, info, products });
  assert.equal(second.stage, "confirm");
  assert.equal(second.written, "verity");
  assert.match(second.text, /2 x Slim Tea = ₱1,198/);
  assert.match(second.text, /Tama po ba lahat\?$/);

  const after = [...history, buyer(details), shop(second.text)];
  const say = (message: string, h = after) => yesTurn({ order: second.order, message, history: h, info, products });
  for (const yes of ["opo tama po", "ok po salamat", "sige po thank you", "👍"]) assert.equal(say(yes)?.stage, "done", yes);
  for (const no of ["hindi po, mali address", "ok po ba yan?", "sige pero 3 na lang", "ok ayoko na po", "sige saka na lang po", "ok po pag-isipan ko", "ok padagdag ng isa", "sige po bukas na lang"]) assert.equal(say(no), null, no);

  // A question after the summary must not trap the order: the next yes shows the summary again.
  const asked = [...after, buyer("magkano po shipping?"), shop("₱80 po Metro Manila")];
  const again = say("opo tama po", asked);
  assert.equal(again?.stage, "confirm");
  assert.match(again?.text ?? "", /Tama po ba lahat\?$/);
  const finished = [...after, buyer("opo"), shop(say("opo")?.text ?? "")];
  assert.equal(stageOf(second.order, finished), "done", "it stays done");
  assert.equal(say("ok po", finished), null);
});

test("a changed quantity gets a new summary", () => {
  const before = groundOrder(full, [buyer(typed)], info, products);
  const t = sellerTurn({ out: out({ ...full, items: [{ product: "Slim Tea", qty: 3 }] }), before, message: "gawin nyo pong 3", history: [buyer(typed), shop(orderSummary(before, info, products, true))], info, products });
  assert.equal(t.stage, "confirm");
  assert.match(t.text, /3 x Slim Tea = ₱1,797/);
});

test("an AI reply that is not usable is not used", () => {
  assert.equal(readSellerOut("sorry"), null);
  assert.deepEqual(readSellerOut('{"reply":"Hi po","order":{"items":[{"product":"Slim Tea","qty":-1}]}}'), { reply: "Hi po", handoff: false, order: EMPTY_ORDER });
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

test("a detail that is only close to what was typed is dropped", () => {
  const chat = [buyer(typed)];
  const g = (o: Partial<SellerOrder>, c = chat) => groundOrder({ ...full, ...o }, c, info, products);
  for (const address of ["14 Rosas St, Brgy Uno, Pasig", "12 Rosas St, Brgy Uno, Makati", "12 Rosas St, Brgy Uno, Pasig City 1600"]) assert.equal(g({ address }).address, "", address);
  assert.ok(g({ address: "12 Rosas Street, Brgy Uno, Pasig City" }).address);
  assert.deepEqual(g({ items: [{ product: "Slim Tea", qty: 2 }, { product: "Fit Coffee", qty: 1 }] }).items, full.items);
  for (const qty of [12, 123, 1]) assert.deepEqual(g({ items: [{ product: "Slim Tea", qty }] }).items, [], String(qty));
  assert.equal(g({ items: [{ product: "Slim Tea", qty: 1 }] }, [buyer("pa order po slim tea")]).items.length, 1);
  assert.equal(g({ items: [{ product: "Slim Tea", qty: 2 }] }, [buyer("isang pares po ng slim tea")]).items.length, 1);
  assert.equal(g({ items: [{ product: "Slim Tea", qty: 1 }] }, [shop("Slim Tea po, herbal drink."), buyer("sige isa po nyan")]).items.length, 1);
  assert.equal(groundOrder({ ...full, payment: "GCash" }, [buyer("gcash po")], { ...info, payment: "COD only, walang GCash" }, products).payment, "");
});

test("more claims that must not pass, and honest replies that must", () => {
  const i = { ...info, about: "Slim Tea is a herbal drink. Not safe for pregnant women. FDA registered." };
  for (const bad of ["Nakakabawas po ng timbang", "Pampapayat po talaga ito", "Papayatin kayo nito", "Matatanggal ang bilbil", "Nakakababa po ng blood sugar", "Makakatulong po ito sa diabetes", "Pwede po sa buntis", "Safe po ito sa lahat", "Safe po ito", "FDA approved po"]) assert.equal(claimsAreOurs(bad, i, products), false, bad);
  for (const good of ["FDA registered po ito.", "Hindi po namin masasabi kung ilang kilo ang mababawas.", "Slim Tea po, ₱599. Ilan po ang gusto ninyo?", "Galing po kami sa Makati."]) assert.equal(claimsAreOurs(good, i, products), true, good);
});

test("ordering words reach the AI while selling", () => {
  const ask = (message: string, selling: "talk" | "order") => answerBuyer({ message, history: [], info, products, handoff: ["complaints", "refunds"], selling }).by;
  for (const m of ["COD na lang po", "gcash na lang po", "COD po ako", "Order na po ako ng slim tea", "pa order po ako slim tea cod"]) assert.equal(ask(m, "talk"), "ai", m);
  assert.equal(ask("Mali po ang address, 14 Rosas St dapat", "order"), "ai");
  for (const m of ["bayad na po ako", "nasaan na po order ko", "sira po yung dumating"]) assert.equal(ask(m, "talk"), "person", m);
  for (const m of ["may PCOS po ako pwede ba", "safe ba sa may acid reflux", "mataas ang sugar ko pwede ba", "safe po ba sa 15 years old?"]) assert.equal(ask(m, "order"), "person", m);
  assert.equal(isYes("sugar free po ba?"), false);
});

test("repeating the buyer's own details is fine, a made-up gift is not", () => {
  const o = { ...full, phone: "09171234567", address: "123 Rizal St, Pasig" };
  const fine = (t: string) => amountsAreReal(withoutDetails(t, o), "", info, products);
  assert.ok(fine("Noted po, 123 Rizal St, Pasig, 0917 123 4567 po."));
  assert.ok(!fine("₱123 po ang isa"));
  for (const bad of ["May libreng shaker po", "May freebie po kayo", "Buy one take one po", "May bawas po kapag 3"]) assert.ok(!fine(bad), bad);
});

test("quantities as buyers type them", () => {
  const got = (chat: BotMessage[], items = [{ product: "Slim Tea", qty: 2 }], address = "") => groundOrder({ ...EMPTY_ORDER, address, items }, chat, info, products).items;
  for (const m of ["2 cod", "2, COD po", "2 pong slim tea", "2 ung slim tea", "2 bote po", "2 sachet", "2 nga po", "2 please", "x2", "2pcs", "dalawa po"]) {
    assert.equal(got([buyer("pa order po slim tea"), shop("Ilan po?"), buyer(m)]).length, 1, m);
  }
  const home = [buyer("pa order po slim tea cod"), buyer("Ana Reyes 0917 123 4567 Pasig City Blk 5 Lot 12")];
  assert.equal(got(home, [{ product: "Slim Tea", qty: 1 }], "Pasig City Blk 5 Lot 12").length, 1);
  assert.equal(got(home, [{ product: "Slim Tea", qty: 5 }], "Pasig City Blk 5 Lot 12").length, 0);
  assert.equal(got([buyer("magkano slim tea?"), shop("₱599 po. May Fit Coffee din po."), buyer("yung kape na lang po 2")], [{ product: "Fit Coffee", qty: 2 }]).length, 1);
  assert.equal(got([shop("Slim Tea at Fit Coffee po."), buyer("both po tig 1")], [{ product: "Slim Tea", qty: 1 }, { product: "Fit Coffee", qty: 1 }]).length, 2);
});

test("the AI cannot speak for Verity's summary", () => {
  const before = groundOrder(full, [buyer(typed)], info, products);
  const history = [buyer(typed), shop(orderSummary(before, info, products, true))];
  const three = [{ product: "Slim Tea", qty: 3 }];
  const more = sellerTurn({ out: out({ ...full, items: three }, { reply: "Ginawa ko na pong 3. Tama po ba lahat?" }), before, message: "paki dagdagan ng isa pa", history, info, products });
  assert.match(more.text, /3 x Slim Tea/);
  const nine = sellerTurn({ out: out({ ...full, items: [{ product: "Slim Tea", qty: 9 }] }, { reply: "9 na po." }), before, message: "sige", history, info, products });
  assert.match(nine.text, /2 x Slim Tea/, "the buyer sees what is really on the order");
  const early = sellerTurn({ out: out({ ...EMPTY_ORDER, items: full.items }, { reply: "Salamat po! Kumpleto na ang order ninyo." }), before: EMPTY_ORDER, message: "2 slim tea po", history: [], info, products });
  assert.equal(early.written, "verity");
  assert.match(early.text, /paki-send po: buong pangalan/);
  assert.equal(yesTurn({ order: before, message: "opo", history: [...history, shop("Ginawa ko na pong 3. Tama po ba lahat?")], info, products })?.stage, "confirm");
});

test("second round: claims, payment, address and yes", () => {
  for (const bad of ["Walang masamang epekto po", "Mawawala po ang sakit nyo", "Liliit po ang tiyan nyo", "Sexy na po kayo in 1 week", "Nakaka-slim po", "Pwede po yan kahit kanino", "Pumayat po sila"]) assert.equal(claimsAreOurs(bad, info, products), false, bad);
  assert.ok(claimsAreOurs("Opo FDA registered po ito", { ...info, about: "FDA registered" }, products));
  assert.ok(claimsAreOurs("Hindi po ito gamot.", info, products));
  assert.equal(groundOrder(full, [buyer(typed)], { ...info, payment: "COD nationwide po walang downpayment" }, products).payment, "COD");
  assert.ok(groundOrder({ ...full, address: "Blk 5 Lot 2 Rosas, Quezon City" }, [buyer("blk5 lot2 rosas QC")], info, products).address);
  for (const y of ["oo nga po", "opo proceed na po", "👍🏻", "❤️"]) assert.ok(isYes(y), y);
  for (const n of ["👎", "", " "]) assert.ok(!isYes(n), n);
  for (const m of ["ilang araw po bago dumating", "hindi pa po ako nagbabayad", "pa update po ng address 14 Rosas St"]) assert.notEqual(answerBuyer({ message: m, history: [], info, products, handoff: [], selling: "order" }).by, "person", m);
});

test("made-up popularity is held back, asking for a goal is not", () => {
  for (const bad of ["Para sa glowing skin, marami po kaming customer na nagugustuhan ang aming Slim Tea.", "Best seller po namin ito", "Subok na po ng marami", "Nakakaputi po", "Patok po ito ngayon"]) assert.equal(claimsAreOurs(bad, info, products), false, bad);
  assert.ok(claimsAreOurs("Best seller po namin ang Slim Tea", { ...info, about: "Best seller ang Slim Tea" }, products));
  for (const good of ["Gusto nyo po bang pumayat?", "Alin po ang gusto ninyo?", "Marami pa po kaming stock."]) assert.ok(claimsAreOurs(good, info, products), good);
});

test("a reworded address does not hide a quantity of one; giving up is not a yes", () => {
  const chat = [buyer("pa order po slim tea cod Ana Reyes 0917 123 4567 12 Rosas Uno Pasig")];
  assert.equal(groundOrder({ ...EMPTY_ORDER, address: "12 Rosas, Uno, Pasig City", items: [{ product: "Slim Tea", qty: 1 }] }, chat, info, products).items.length, 1);
  assert.equal(answerBuyer({ message: "ok ayoko na po", history: [], info, products, handoff: [], selling: "order" }).by, "person");
});

test("a house number equal to the quantity, and everyday words about liking", () => {
  const chat = [buyer("slim tea po 3 COD, Ana Reyes 09171234567, 3 Rizal Street Pasig")];
  assert.equal(groundOrder({ ...EMPTY_ORDER, address: "3 Rizal Street, Pasig City", items: [{ product: "Slim Tea", qty: 3 }] }, chat, info, products).items.length, 1);
  for (const bad of ["Marami na pong bumili nito", "Madami na pong umorder nito", "Nagustuhan po ng lahat"]) assert.equal(claimsAreOurs(bad, info, products), false, bad);
  for (const good of ["Kung magustuhan nyo po, order lang po kayo", "Alin po ang nagustuhan ninyo?"]) assert.ok(claimsAreOurs(good, info, products), good);
  assert.ok(speaksForVerity("Salamat po! Kumpleto na ang order ninyo."));
});

test("the part of a message the shop has answered is answered", () => {
  const ask = (message: string) => answerParts({ message, history: [], info: { ...info, delivery: "2 to 3 days po" }, products, handoff: ["complaints"], selling: "talk" });
  assert.equal(ask("nakakapayat din po ba yan? ilang araw po delivery?"), "2 to 3 days po");
  assert.equal(ask("pwede po ba sa buntis? may COD po ba?"), "COD at GCash po");
  assert.equal(ask("ilang araw po delivery?"), "", "one question is not a part");
  assert.equal(ask("sira po yung dumating. ano na po?"), "");
  assert.equal(ask("nakakapayat po ba? salamat po"), "");
  // Never a "safe" answer, a price or an order form beside a health question.
  const faq = { ...info, faqs: [{ ask: "safe, ligtas", answer: "Opo, safe po." }] };
  for (const m of ["Buntis po ako. safe po ba?", "nag chemo po ako. safe po ba?", "buntis po ako. pabili po ng slim tea", "buntis po ako. magkano po?", "buntis po ako. ilang araw po?"]) {
    const o = { message: m, history: [], info: faq, products, handoff: [], selling: "talk" as const };
    assert.equal(answerParts(o), "", m);
    assert.equal(answerBuyer(o).by, "person", m);
  }
});
