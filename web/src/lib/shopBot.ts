// Verity Bot: answers a buyer from the shop's own data, with no AI and no cost. Pure, so it can be tested.
// It answers only when it understands every word of the message. Anything else goes to the AI ("ai") or to a
// team member ("person"), because a wrong price costs a seller more than an AI reply does.

export type BotFaq = { ask: string; answer: string };
/** `about`: what the AI may say about the products. `style`: "ai" talks in every message; "saver" uses the AI only when the rules are not sure. */
export type BotInfo = { about: string; style: "ai" | "saver"; payment: string; shipping: string; delivery: string; location: string; faqs: BotFaq[] };
export type BotProduct = { name: string; price_centavos: number | null; in_stock: boolean | null };
export type BotMessage = { from: "buyer" | "shop"; text: string };
/** `missing`: what the shop has not told Verity yet, so the owner knows what to add. */
export type BotReply =
  /** `fixed`: send it as it is, even when the AI does the talking (thanks, a greeting, the shop's own health answer). */
  | { by: "rules"; text: string; fixed?: boolean }
  | { by: "person"; text: string; why: string; missing?: string[] }
  | { by: "ai" };

export const EMPTY_INFO: BotInfo = { about: "", style: "ai", payment: "", shipping: "", delivery: "", location: "", faqs: [] };
export const MAX_FAQS = 15;
const FIELDS = ["payment", "shipping", "delivery", "location"] as const;
const FIELD_NAME = { payment: "how buyers can pay", shipping: "your shipping fee", delivery: "how long delivery takes", location: "where your shop is" };

/** The saved answers, or what someone typed, with anything odd dropped and long text cut. */
export function readBotInfo(v: unknown): BotInfo {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const text = (x: unknown, max: number) => (typeof x === "string" ? x.trim().slice(0, max) : "");
  const info: BotInfo = { ...EMPTY_INFO, faqs: [] };
  info.about = text(o.about, 3000);
  if (o.style === "saver") info.style = "saver";
  for (const f of FIELDS) info[f] = text(o[f], 300);
  for (const f of Array.isArray(o.faqs) ? o.faqs : []) {
    const faq = { ask: text(f?.ask, 200), answer: text(f?.answer, 400) };
    if (phrases(faq.ask).length && faq.answer && info.faqs.length < MAX_FAQS) info.faqs.push(faq);
  }
  return info;
}

const words = (s: string) => new Set(s.split(" "));
const FILLER = words(
  "po poh pu ba ang yung ung yong iyong na ng nang sa ito to eto yan iyan nito niyan nyan nyo niyo ninyo inyo kayo kau ko ako kami pa pala lang lng naman nmn " +
  "at and the a an is are of for do does you your u i it this that have can please pls plz mam maam sir sis sissy bes boss ate kuya admin seller may mga isa each per " +
  "piece pcs pc mag kung if ok okay sige cge gusto want would like interested still there bang pong pang or accept",
);
const INTENTS = {
  price: words("magkano magkanu mgkano magkno hm price prices presyo pricelist"),
  stock: words("available avail stock stocks meron mayroon onhand"),
  payment: words("cod gcash maya paymaya cash payment bayad magbayad bayaran pay bank"),
  shipping: words("sf shipping fee deliver delivery nagdedeliver nagdeliver nagpapadala nagship ship"),
  delivery: words("kailan kelan katagal araw days when"),
  location: words("location located loc saan san where pickup store shop tindahan"),
  order: words("order orders paorder umorder oorder pabili bibili bili buy mine"),
  greeting: words("hi hello hey helo gandang magandang"),
  thanks: words("salamat thanks thank ty tysm"),
};
type Intent = keyof typeof INTENTS;

// Words that only mean something together, folded into one word or dropped first.
const FOLD: [RegExp, string][] = [
  [/\bcash on delivery\b/g, "cod"],
  [/\bhow much\b/g, "magkano"],
  [/\bhow long\b|\bgaano (po )?katagal\b|\bilang (po )?(araw|days)\b|\bhow many days\b/g, "katagal"],
  [/\b(nasaan|nasan|asan)\b/g, "saan"],
  [/\bpick up\b/g, "pickup"],
  [/\bon hand\b/g, "onhand"],
  [/\bmode of payment\b|\bmop\b/g, "payment"],
  [/\bhow to order\b|\bpaano (po )?(um|mag )?order\b/g, "order"],
  [/\b(good|magandang|gandang) (morning|afternoon|evening|day|araw|umaga|hapon|gabi|tanghali)( po)?\b/g, "hello"],
  [/\bthank you\b/g, "thanks"],
];

/** "Ano po mga products nyo?": the whole list, not one product. */
const LIST = words("products product items item paninda tinda benta binebenta binibenta list lista catalog catalogue menu sell selling");
const LIST_ALSO = words("ano anong what whats which pwede show send pa patingin pahingi lahat all");
const MAX_LIST = 10;
function asksForList(msg: string[], vocab: Set<string>, history: BotMessage[]) {
  const all = new Set(msg);
  if (msg.some((t) => vocab.has(t) || !(LIST.has(t) || LIST_ALSO.has(t) || FILLER.has(t) || INTENTS.price.has(t) || INTENTS.stock.has(t) || INTENTS.greeting.has(t)))) return false;
  const lists = msg.some((t) => LIST.has(t)) || (msg.some((t) => INTENTS.stock.has(t)) && (all.has("ano") || all.has("anong") || all.has("what")));
  if (!lists || ["na", "ko", "ako", "my", "have"].some((t) => all.has(t) && !(t === "have" && all.has("you")))) return false;
  // "Yung item" is one they saw somewhere. "Magkano lahat" after a talk is their own total.
  if (!all.has("mga") && ["yung", "ung", "yong", "ito", "this", "yan", "that", "the", "isa"].some((t) => all.has(t))) return false;
  const every = all.has("lahat") || all.has("all");
  if (every && msg.some((t) => INTENTS.stock.has(t))) return false; // "is everything available?"
  if (all.has("send") && (all.has("item") || all.has("items"))) return false; // "send my item"
  if (["nyo", "niyo", "ninyo", "your", "you"].some((t) => all.has(t))) return true;
  const before = history.filter((m) => m.from === "buyer").map((m) => tokens(m.text));
  return !(every && before.length) && !(msg.some((t) => INTENTS.price.has(t)) && before.some((said) => said.some((t) => INTENTS.order.has(t))));
}

export const normal = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/['’]/g, "").replace(/(\d),(?=\d{3})/g, "$1")
    .replace(/[^\p{L}\p{N}.]+/gu, " ").replace(/\.(?!\d)|(?<!\d)\./g, " ").replace(/\s+/g, " ").trim();
const tokens = (s: string) => normal(s).split(" ").filter(Boolean);
const phrases = (ask: string) => ask.split(",").map(normal).filter(Boolean);

/** Always for a team member: the bot cannot check who is asking, or the buyer wants a person. */
const ALWAYS: [string, RegExp][] = [
  ["asking about their order", new RegExp([
    "\\w*cancel\\w*", "tracking", "track", "waybill", "follow up", "ff up", "status", "update",
    "(nasaan|nasan|asan)(?! (po |ba |na )*(kayo|shop|store|tindahan|location))", "where( is|s) my",
    "wala( ko| po| parin| pa rin)* pa", "(hindi|di)( ko| po| parin| rin)* pa",
    "ayoko na( po)?$", "(wag|huwag) na lang( po)?$",
    "darating", "dating", "dumating", "arrived?", "natanggap", "natatanggap", "nakuha", "nakukuha", "received?",
    "(my|have|yung|ung|yong|may|the)( po)? (orders?|parcel|package)", "(parcel|package|padala)( po)? (ko|namin)",
  ].map((p) => `\\b${p}\\b`).join("|"))],
  ["asked for a person", /\b(real person|human|agent|customer service|makausap|kausapin|tao po ba|bot (po )?ba)\b/],
];
/** Topics the owner chose to keep for people, by the keys of HANDOFF_TOPICS. */
const TOPICS: Record<string, [string, RegExp]> = {
  refunds: ["refund or return", /\b(\w*refund\w*|returns?|ibalik|ibabalik|pabalik|isauli|balik pera|money back|\w*palitan|papalit\w*|replacement|exchange)\b/],
  complaints: ["complaint", /\b(\w*sira|\w*sirang|basag|kulang|mali|maling|\w*scam\w*|budol\w*|nabudol|bogus|fake|peke|\w*reklamo|complain\w*|galit|pangit|bagal|wrong|broken|damaged?|defective|expired|walang laman|rash|rashes|allerg\w*|manloloko|niloko)\b/],
  legal: ["legal matter", /\b(dti|legal|abogado|lawyer|attorney|pulis|police|kaso|\w*kasuhan|kinasuhan|\w*demanda\w*|sue|nbi|\w*report)\b/],
  threats: ["threat", /\b(papatay\w*|patayin|sasaktan|saktan|susunugin|gaganti|kill|hurt you)\b/],
  discounts: ["discount", /\b(discount\w*|diskwento|tawad|less|last price|bawas|promos?|sale|vouchers?)\b/],
  bulk: ["bulk order", /\b(bulk|wholesale\w*|resale|resell\w*|maramihan|pakyaw|distributor)\b/],
};

/** Health questions go to a person, unless the shop wrote its own answer to them. */
const HEALTH = /\b(buntis|pregnant|pregnancy|nagpapadede|nagpapasuso|breast ?feed\w*|lactating|diabet\w*|high ?blood|hypertension|altapresyon|maintenance|kidney|thyroid|side effects?|overdose|menor de edad|(may|have) (sakit|ulcer|asthma|hika)|pcos|gerd|\w*chemo\w*|\w*dialysis|allerg\w*|inoperahan|naoperahan|operasyon|acid reflux|acidic|cancer|stroke|cholesterol|heart (problem|disease|condition)|sakit sa puso|(mataas|high)( po)?( ang| ung| yung)?( blood)? sugar|(iniinom|umiinom)( \w+){0,3} gamot|para sa bata|([1-9]|1[0-7]) (years? old|yrs? old|taong gulang|yo))\b/;
export const isHealth = (s: string) => HEALTH.test(normal(s));

const ENGLISH = words("how much is are the do does you your what when where price available have can deliver ship shipping order buy pay");
const TAGALOG = words("po ba ang yung ung magkano presyo meron paano umorder oorder paorder pabili sa kayo ko ako pa lang naman nyo niyo salamat saan kailan may magandang bayad hm sis ate kuya");

const peso = (c: number) => `₱${(c / 100).toLocaleString("en-PH", { maximumFractionDigits: 2 })}`;

const productTokens = (p: BotProduct) => new Set(tokens(p.name).filter((t) => !FILLER.has(t)));
/** The message's words that appear in a product name ("serums" also finds "serum"). */
function namedIn(msg: string[], vocab: Set<string>) {
  const found = new Map<string, string>();
  for (const t of msg) {
    if (FILLER.has(t)) continue;
    if (vocab.has(t)) found.set(t, t);
    else if (t.length > 3 && t.endsWith("s") && vocab.has(t.slice(0, -1))) found.set(t, t.slice(0, -1));
  }
  return found;
}

const fold = (text: string) => FOLD.reduce((s, [from, to]) => s.replace(from, to), normal(text));

/** Reply in the buyer's language; Taglish when it cannot tell. */
export const isTagalog = (message: string) => {
  const said = tokens(message);
  return said.some((t) => TAGALOG.has(t)) || !said.some((t) => ENGLISH.has(t));
};

/** `selling`: the AI seller is there to read what the rules cannot ("talk"), or is already taking an order ("order"), where "mali po ang address" is a correction, not a complaint. */
export function answerBuyer(o: { message: string; history: BotMessage[]; info: BotInfo; products: BotProduct[]; handoff: string[]; selling?: "talk" | "order" }): BotReply {
  const { info, products } = o;
  const plain = normal(o.message);
  let msg = fold(o.message).split(" ").filter(Boolean);
  const all = new Set(msg);
  const tl = isTagalog(o.message);
  const say = (tagalog: string, english: string) => (tl ? tagalog : english);
  const person = (why: string, missing?: string[]): BotReply => ({ by: "person", text: personText(tl), why, missing });

  // Two or more words in a row from a product name ("fake nails") are the product, not a complaint.
  const productNames = products.map((p) => ` ${normal(p.name)} `);
  const said = plain.split(" ");
  const inName = said.map((_, i) => [i - 1, i].some((k) => k >= 0 && k + 1 < said.length && productNames.some((n) => n.includes(` ${said[k]} ${said[k + 1]} `))));
  const fixing = o.selling === "order" ? /^(mali|maling|wrong|kulang|palitan|papalitan|orders?|dumating|darating|dating|update)$/ : null;
  const topicText = said.map((t, i) => (inName[i] || fixing?.test(t) ? "x" : t)).join(" ");
  const checked = fixing ? topicText.replace(/\b(hindi|di) pa( po)?( ako)?( po)? (\w*bayad\w*)/g, "x") : topicText;
  for (const [why, re] of [...ALWAYS, ...o.handoff.flatMap((k) => (TOPICS[k] ? [TOPICS[k]] : []))]) if (re.test(checked)) return person(why);
  if (!msg.length) return { by: "ai" };

  const names = products.map((p) => ({ p, set: productTokens(p) }));
  const vocab = new Set(names.flatMap((n) => [...n.set]));

  // The shop's own questions and answers come first.
  const faqs = info.faqs.filter((f) => phrases(f.ask).some((p) => ` ${plain} `.includes(` ${p} `)));
  if (HEALTH.test(topicText)) {
    const own = faqs.find((f) => HEALTH.test(normal(f.ask)));
    return own ? { by: "rules", text: own.answer, fixed: true } : person("a health question");
  }
  if (faqs.length > 2) return { by: "ai" };
  const faqWords = new Set(faqs.flatMap((f) => phrases(f.ask).filter((p) => ` ${plain} `.includes(` ${p} `)).flatMap((p) => [...p.split(" "), ...fold(p).split(" ")])));
  msg = msg.filter((t) => !faqWords.has(t));
  // "Original" can be the shop's question or part of a product's name.
  if ([...faqWords].some((w) => vocab.has(w)) && msg.some((t) => !FILLER.has(t))) return { by: "ai" };

  if (!faqs.length && asksForList(msg, vocab, o.history)) {
    if (!products.length) return person("no products listed", ["your products"]);
    const list = products.slice(0, MAX_LIST).map((p) => `${p.name}${p.price_centavos ? `: ${peso(p.price_centavos)}` : ""}${p.in_stock === false ? " (out of stock)" : ""}`);
    const intro = products.length > MAX_LIST ? say("Ito po ang ilan sa products namin:", "Here are some of our products:") : say("Ito po ang products namin:", "Here are our products:");
    return { by: "rules", text: [intro, ...list, say("Alin po ang gusto ninyo?", "Which one would you like?")].join("\n") };
  }

  const intentOf = (t: string) => (Object.keys(INTENTS) as Intent[]).find((k) => INTENTS[k].has(t));
  const find = (list: string[]) => {
    const found = [...new Set(namedIn(list, vocab).values())];
    return { found, hits: found.length ? names.filter((n) => found.every((t) => n.set.has(t))).map((n) => n.p) : [] };
  };

  const intents = new Set<Intent>();
  const named = namedIn(msg, vocab);
  for (const t of msg) {
    const intent = intentOf(t);
    if (intent && named.has(t)) return { by: "ai" }; // "GCash load" the product, or paying with GCash?
    if (intent) intents.add(intent);
    else if (!named.has(t) && !FILLER.has(t)) return { by: "ai" }; // a word it does not know
  }
  const has = (k: Intent) => intents.has(k);
  const any = (...list: string[]) => list.some((t) => all.has(t));
  const current = find(msg);
  const product = current.found.length > 0;
  if (product && !current.hits.length) return { by: "ai" }; // words from two different products
  // "3 soap": three soaps, or the bundle of 3?
  if (said.some((t, i) => /^\d+$/.test(t) && named.has(t) && !inName[i])) return { by: "ai" };

  // "Bayad na po ako", "saan na po", "nagship na ba": about something they already ordered or paid.
  // "COD na lang po" and "Order na po ako" look the same to the rules, so while selling the AI reads them.
  const paid = /\b(bayad|nagbayad|nakapagbayad|paid|nagship|nagpadala)( ko)? na\b/.test(plain);
  const theirs = (): BotReply => (o.selling && !paid ? { by: "ai" } : person("asking about their order"));
  const service = has("payment") || has("shipping") || has("delivery") || has("location");
  if (service && any("na", "ko", "ako", "kami", "my", "have")) return theirs();
  if (has("order") && (has("delivery") || has("location") || any("na", "my", "have"))) return theirs();

  // "Thank you sa order" is only thanks. "Pa order po ng serum, thank you" is an order.
  const thanksFor = /^((ok|okay|sige|hi|hello|po) )*(salamat|thanks|thank you|ty)( po)*( sa| for) /.test(plain);
  if (has("thanks") && (thanksFor || (!service && !product && !faqs.length && !has("price") && !has("stock") && !has("order")))) {
    if (service || has("price") || has("stock") || faqs.length || (has("order") && product)) return { by: "ai" };
    return { by: "rules", text: say("Salamat din po!", "Thank you too!"), fixed: true };
  }

  // Words that need the rest of the question before they mean anything.
  const when = any("kailan", "kelan", "when");
  const where = any("saan", "san", "where");
  if (when && !has("shipping")) return { by: "ai" };
  if (has("delivery") && product && !has("shipping")) return { by: "ai" };
  if (has("location") && (product || has("payment") || has("shipping") || has("order"))) return { by: "ai" };
  if (has("location") && !(where ? any("kayo", "you", "your", "inyo", "nyo", "niyo", "ninyo", "shop", "store", "tindahan", "location", "located", "loc", "pickup") : any("location", "located", "loc", "pickup"))) return { by: "ai" };
  const justPay = any("bayad", "magbayad", "bayaran", "pay") && !any("cod", "gcash", "maya", "paymaya", "cash", "payment", "bank");
  if (justPay && has("shipping")) intents.delete("payment"); // "may bayad ba shipping"
  else if (justPay && has("price") && !product) return { by: "ai" }; // "magkano bayad" asks for their own total
  if (has("delivery") && !any("sf", "fee", "shipping")) intents.delete("shipping");

  const about = has("payment") || has("shipping") || has("delivery") || has("location") || has("order") || faqs.length > 0;
  if (about && !product) {
    intents.delete("stock");
    if (has("shipping") || faqs.length) intents.delete("price");
  }

  const lines = faqs.map((f) => f.answer);
  const missing: string[] = [];

  if (has("price") || has("stock") || has("order") || product) {
    if (!products.length) return person("no products listed", ["your products"]);
    let hits = current.hits;
    if (!product) {
      // The product they were just talking about. Any message in between that the rules do not fully understand
      // may have changed the subject, so the AI reads the chat instead.
      const recent = o.history.slice(-8);
      let at = -1;
      for (let i = recent.length - 1; i >= 0 && at < 0; i--) {
        if (recent[i].from !== "buyer") continue;
        const words = fold(recent[i].text).split(" ").filter(Boolean);
        const w = namedIn(words, vocab);
        if (asksForList(words, vocab, [])) continue;
        if (words.some((t) => !w.has(t) && !FILLER.has(t) && !intentOf(t))) return { by: "ai" };
        if (w.size) at = i;
      }
      if (at >= 0) {
        hits = find(fold(recent[at].text).split(" ")).hits;
        if (!hits.length) return { by: "ai" };
        // Since then the shop named another product, or took the order, or the talk moved to shipping.
        const same = new Set(names.filter((n) => hits.includes(n.p)).flatMap((n) => [...n.set]));
        const since = recent.slice(at + 1).filter((m) => m.from === "shop").map((m) => tokens(m.text));
        if (since.some((list) => [...namedIn(list, vocab).values()].some((t) => !same.has(t)))) return { by: "ai" };
        if (has("order") && since.some((list) => list.some((t) => /^(received|confirmed|noted)$/.test(t)))) return { by: "ai" };
        const last = recent.filter((m) => m.from === "buyer").at(-1);
        if (has("price") && last && fold(last.text).split(" ").some((t) => intentOf(t) === "shipping")) return { by: "ai" };
      } else hits = products.length <= 5 ? products : [];
    }
    if (!hits.length || hits.length > 5) {
      lines.push(has("order") ? orderForm(tl) : say("Alin pong product ang gusto ninyo?", "Which product would you like?"));
    } else {
      const gone = hits.every((p) => p.in_stock === false);
      const noPrice = hits.find((p) => !p.price_centavos);
      const noStock = has("stock") ? hits.find((p) => p.in_stock === null) : undefined;
      if (noPrice) missing.push(`the price of ${noPrice.name}`);
      if (noStock) missing.push(`the stock count of ${noStock.name}`);
      if (hits.length === 1) {
        const p = hits[0];
        const stock = p.in_stock === false ? say(" Out of stock po ngayon.", " It is out of stock right now.")
          : has("stock") ? say(" Available pa po.", " It is available.") : "";
        lines.push(`${p.name}: ${peso(p.price_centavos ?? 0)}.${stock}`);
      } else {
        lines.push(hits.map((p) => `${p.name}: ${peso(p.price_centavos ?? 0)}${p.in_stock === false ? " (out of stock)" : has("stock") ? " (available)" : ""}`).join("\n"));
      }
      if (has("order") && !gone) lines.push(orderForm(tl));
      else if (!gone && !about) lines.push(say("Order po ba kayo?", "Would you like to order?"));
    }
  }
  for (const f of FIELDS) {
    if (!has(f)) continue;
    if (info[f]) lines.push(info[f]);
    else missing.push(FIELD_NAME[f]);
  }
  if (missing.length) return person("Verity does not have this answer yet", missing);

  if (!lines.length) {
    if (has("greeting")) return { by: "rules", text: say("Hello po! Ano po ang maitutulong namin?", "Hello! How can we help you?"), fixed: true };
    return { by: "ai" }; // "ok po" means something only in context
  }
  if (has("greeting")) lines.unshift(say("Hello po!", "Hello!"));
  return { by: "rules", text: [...new Set(lines)].join("\n") };
}

/**
 * The payment, shipping, delivery and location questions in a longer message ("nakakapayat ba? ilang araw delivery?" -> the
 * delivery time), or "". Never the shop's own questions or its products: "safe po ba?" means something else beside "buntis po ako".
 */
export function answerParts(o: Parameters<typeof answerBuyer>[0]) {
  const parts = o.message.split(/[?!\n]+|\.(?!\d)/).map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2) return "";
  // "Ilang araw po?" alone may be about how long to take it, not the delivery.
  const clear = (p: string) => !/\b(ilang|araw|days?|katagal|long|kailan|kelan|when)\b/i.test(p) || /deliver|ship|dating|padala/i.test(p);
  const found = parts.filter(clear).map((message) => answerBuyer({ ...o, message, info: { ...o.info, faqs: [] }, products: [] })).flatMap((r) => (r.by === "rules" && !r.fixed ? [r.text] : []));
  return [...new Set(found)].join("\n");
}

const personText = (tl: boolean) =>
  tl ? "Sandali lang po, ipapasa ko kayo sa team namin. Sasagot po sila agad." : "One moment please, I am passing you to our team. They will reply shortly.";
export const askPerson = (message: string) => personText(isTagalog(message));

const orderForm = (tl: boolean) =>
  tl ? "Para sa order, paki-send po: buong pangalan, mobile number, kumpletong address, item at ilan, at paraan ng bayad."
    : "To order, please send: full name, mobile number, complete address, item and quantity, and how you will pay.";

/** What the AI is shown: products that match the chat first, and never the whole list, so each reply stays cheap. */
export function botFacts(o: { message: string; history: BotMessage[]; info: BotInfo; products: BotProduct[] }, max = 20) {
  const said = new Set(tokens([...o.history.slice(-6).map((m) => m.text), o.message].join(" ")).filter((t) => !FILLER.has(t)));
  const score = (p: BotProduct) => [...productTokens(p)].filter((t) => said.has(t) || said.has(`${t}s`)).length;
  const shown = o.products.map((p) => ({ p, s: score(p) })).sort((a, b) => b.s - a.s).slice(0, max).map((x) => x.p);
  const lines = shown.map((p) => `- ${p.name}: ${p.price_centavos ? peso(p.price_centavos) : "price not set"}${p.in_stock === false ? ", out of stock" : ""}`);
  const own = [
    o.info.about && `About the products: ${o.info.about}`, o.info.payment && `Payment: ${o.info.payment}`, o.info.shipping && `Shipping fee: ${o.info.shipping}`,
    o.info.delivery && `Delivery time: ${o.info.delivery}`, o.info.location && `Shop location: ${o.info.location}`,
    ...o.info.faqs.map((f) => `About ${f.ask}: ${f.answer}`),
  ].filter(Boolean);
  return [
    lines.length ? `Products and prices:\n${lines.join("\n")}` : "Products: none listed yet.",
    shown.length < o.products.length ? `(${o.products.length - shown.length} more products are not shown. Never say the shop does not sell something.)` : "",
    own.length ? `The shop's own answers:\n${own.join("\n")}` : "",
  ].filter(Boolean).join("\n\n");
}

const NUMBER = /(₱|\bphp\.?|\bp)?\s*(\d[\d,]*(?:\.\d+)?)(k\b)?(\s*(?:pesos?|piso|php)\b)?(\s*(?:ml|g|kg|l|pcs?|pieces?|piraso|days?|araw|hours?|hrs?|oras|am|pm|mins?|minutes?)\b)?/gi;
const cents = (n: string) => Math.round(Number(n.replace(/,/g, "")) * 100);
const PROMISE = /%|\bfree\b|\blibre\w*|\bfreebies?\b|\bregalo\b|\bgifts?\b|\bbawas\b|\bvouchers?\b|\btake (?:1|one)\b|\bbuy (?:one|two)\b|\boff\b|\bdiscount\w*|\bsale\b|\bpromo\w*|\bbuy \d+/gi;

/**
 * False when a reply promises an amount or a deal the shop never gave: the AI made it up, so a person answers instead.
 * A price must belong to the product named beside it (or, when none is named, to the one in the chat).
 * When in doubt it says false.
 */
export function amountsAreReal(reply: string, chat: string, info: BotInfo, products: BotProduct[]) {
  const own = [info.about, info.payment, info.shipping, info.delivery, info.location, ...info.faqs.map((f) => f.answer)].join(" \n ");
  const ownLower = own.toLowerCase();
  if ((reply.replace(/feel free/gi, "").match(PROMISE) ?? []).some((w) => !ownLower.includes(w.toLowerCase().replace(/^libre.*/, "libre")))) return false;
  if (/\b(hundred|thousand|\w*daang?|\w*libo|\w*libong)\b/i.test(reply)) return false;
  const ownAmounts = new Set([...own.matchAll(NUMBER)].filter((m) => !m[5] && (m[1] || m[4] || cents(m[2]) >= 2000)).map((m) => cents(m[2])));
  const ownNumbers = new Set([...own.matchAll(/\d[\d,]*/g)].map((m) => cents(m[0])));
  const quantities = new Set([...`${reply} ${chat}`.replace(/\d+\s*(?:to|-|–)\s*\d+|\d+\s*(?:days?|araw|hours?|hrs?|oras)\b/gi, " ").matchAll(/(?<![\d.,₱])\d{1,2}(?![\d.,])/g)].map((m) => Number(m[0])));

  const sets = products.map((p) => ({ p, set: productTokens(p) }));
  /** The products a text means: "Glow Serum" is not also Glow Soap. */
  const meant = (text: string) => {
    const said = tokens(text);
    const m = sets.map(({ p, set }) => ({ p, w: new Set(namedIn(said, set).values()) })).filter((x) => x.w.size);
    return m.filter((x) => !m.some((y) => y.w.size > x.w.size && [...x.w].every((t) => y.w.has(t)))).map((x) => x.p);
  };
  const inReply = meant(reply);
  const context = inReply.length ? inReply : meant(chat);

  return reply.split(/[\n;!?]|,(?!\d)|\.(?!\d)|\s(?:at|and|tapos|then|while)\s/).join("\u0000").replace(/\b(php|p)\u0000/gi, "$1 ").split("\u0000").every((part) => {
    const here = meant(part);
    const about = here.length ? here : context;
    const nameNumbers = new Set(here.flatMap((p) => tokens(p.name)));
    return [...part.matchAll(NUMBER)].every((m) => {
      const [, before, n, thousand, after, unit] = m;
      if (thousand) return false;
      const a = cents(n);
      if (!before && !after) {
        // "SPF50" is part of a name, but only when a product really has that word.
        const word = part.slice(0, m.index + m[0].indexOf(n)).match(/[a-z]+$/i)?.[0];
        if (word && sets.some(({ set }) => set.has(`${word}${n}`.toLowerCase()))) return true;
        if (unit || (a < 2000 && !/^\s*(?:lang|only)\b/i.test(part.slice(m.index + m[0].length))) || nameNumbers.has(n) || (!here.length && ownNumbers.has(a)) || n.length >= 7) return true;
      }
      // A shipping fee is not a product's price.
      if (ownAmounts.has(a) && (!here.length || /\b(shipping|sf|fee|deliver\w*|padala)\b/i.test(part))) return true;
      const forMany = Number(part.match(/\b(?:para sa|for)\s+(\d+)\b/i)?.[1] ?? 1);
      return about.some((p) => {
        const q = p.price_centavos ? a / p.price_centavos : 0;
        return forMany > 1 ? q === forMany : q === 1 || (Number.isInteger(q) && q > 1 && quantities.has(q));
      });
    });
  });
}
