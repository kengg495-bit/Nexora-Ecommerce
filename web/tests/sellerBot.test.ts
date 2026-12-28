import { test } from "node:test";
import assert from "node:assert/strict";
import { AgentBlocked } from "../src/lib/ai/agents.ts";
import { EMPTY_ORDER, type SellerOrder } from "../src/lib/ai/seller.ts";
import { botTurn, type BotAi } from "../src/lib/ai/sellerBot.ts";
import { EMPTY_INFO, type BotInfo, type BotMessage } from "../src/lib/shopBot.ts";

const info: BotInfo = { ...EMPTY_INFO, about: "Slim Tea is a herbal drink, one sachet a day.", payment: "COD at GCash po", shipping: "₱80 po Metro Manila" };
const products = [{ name: "Slim Tea", price_centavos: 59900, in_stock: true }];
const full: SellerOrder = { name: "Ana Reyes", phone: "0917 123 4567", address: "12 Rosas St, Brgy Uno, Pasig", payment: "COD", items: [{ product: "Slim Tea", qty: 2 }] };
const typed = "Order po ako ng 2 slim tea, COD\nAna Reyes 0917 123 4567 12 Rosas St, Brgy Uno, Pasig";

/** A pretend AI that gives these answers in turn; an Error is thrown instead. */
function fakeAi(...answers: (object | Error)[]) {
  const prompts: string[] = [];
  const ai: BotAi = {
    on: true,
    ask: async (_system, user) => {
      const a = answers[prompts.length];
      prompts.push(user);
      if (a instanceof Error) throw a;
      return { result: JSON.stringify(a), usage: { model: "fake", input_tokens: 1000, output_tokens: 100 } };
    },
    guard: async (work) => (await work()).result,
  };
  return { ai, prompts };
}
const says = (reply: string, order: SellerOrder = EMPTY_ORDER, handoff = false) => ({ reply, handoff, order });
const turn = (message: string, ai: BotAi, all: BotMessage[] = [], orderSoFar = EMPTY_ORDER) =>
  botTurn({ shop: "Test Shop", message, all, orderSoFar, info, products, handoff: [], ai });

test("a whole order in one message, then a yes: the yes needs no AI", async () => {
  const { ai, prompts } = fakeAi(says("Sige po!", full));
  const first = await turn(typed, ai);
  assert.equal(first.stage, "confirm");
  assert.equal(first.total, 119800);
  assert.ok(first.usedAi && first.cost > 0);
  const yes = await turn("opo tama po", ai, [{ from: "buyer", text: typed }, { from: "shop", text: first.text }], first.order);
  assert.equal(yes.stage, "done");
  assert.equal(yes.by, "rules");
  assert.equal(yes.usedAi, false);
  assert.equal(prompts.length, 1);
});

test("an invented price is never sent: one more try, then a person", async () => {
  const { ai, prompts } = fakeAi(says("₱199 na lang po ngayon!"), says("₱150 po, promo!"));
  const r = await turn("hmm sige nga kwento ka pa", ai);
  assert.equal(prompts.length, 2);
  assert.match(prompts[1], /Your last reply was not sent/);
  assert.equal(r.by, "person");
  assert.doesNotMatch(r.text, /199|150/);
});

test("a health question goes to a person without asking the AI", async () => {
  const { ai, prompts } = fakeAi();
  const r = await turn("Buntis po ako, safe po ba?", ai);
  assert.equal(r.by, "person");
  assert.equal(prompts.length, 0);
});

test("AI off, over its limit or busy: a person, and the note says why", async () => {
  const message = "hmm sige nga kwento ka pa";
  const off = await turn(message, { ...fakeAi().ai, on: false });
  assert.equal(off.by, "person");
  assert.match(off.note ?? "", /not switched on/);
  const limit = await turn(message, { ...fakeAi().ai, guard: async () => { throw new AgentBlocked("Allowance used up."); } });
  assert.equal(limit.note, "Allowance used up.");
  assert.equal(limit.usedAi, false);
  const busy = await turn(message, fakeAi(new Error("gemini 503")).ai);
  assert.equal(busy.by, "person");
  assert.match(busy.note ?? "", /busy/);
});
