// The Verity Bot's whole decision for one buyer message: ready answers, the AI Seller, or a person.
// The test chat and the auto-reply on real Pages both use it, so what the owner tests is what buyers get.
// It reads no database and knows no signed-in user: the caller brings the shop's data and the way to ask the AI.
import { AgentBlocked, HANDOFF_TOPICS } from "./agents.ts";
import { conversationText } from "./chatResponder.ts";
import type { Usage } from "./runner.ts";
import {
  claimsAreOurs, groundOrder, missingFrom, orderTotal, readOrder, readSellerOut, replyCostPesos, SELLER_SCHEMA, sellerPrompt, sellerSystem, sellerTurn,
  speaksForVerity, stageOf, withoutDetails, yesTurn,
  type SellerOrder, type SellerStage,
} from "./seller.ts";
import { amountsAreReal, answerBuyer, answerParts, askPerson, botFacts, type BotInfo, type BotMessage, type BotProduct, type BotReply } from "../shopBot.ts";

type AiAnswer = { result: string; usage: Usage };
export type BotAi = {
  /** False when this site has no AI set up. */
  on: boolean;
  ask: (system: string, user: string, schema: Record<string, unknown>) => Promise<AiAnswer>;
  /** Checks the limits, runs the call and logs it. Throws AgentBlocked when it is not allowed. */
  guard: (work: () => Promise<AiAnswer>) => Promise<string>;
};

/** `usedAi`: the AI was asked, even when its reply was then held back. `cost`: pesos at paid AI prices. */
export type BotTurn = { by: "rules" | "ai" | "person"; usedAi: boolean; cost: number; text: string; note?: string; /** The AI did not answer (busy or down): another try may work. */ aiFailed?: boolean; order: SellerOrder; missing: string[]; total: number; stage: SellerStage };

/** The shop's product rows as the bot reads them. */
export const botProducts = (rows: { name: unknown; selling_price_centavos: unknown; stock_tracked: unknown; stock_on_hand: unknown }[]): BotProduct[] =>
  rows.map((p) => ({ name: String(p.name), price_centavos: Number(p.selling_price_centavos) || null, in_stock: p.stock_tracked ? Number(p.stock_on_hand) > 0 : null }));

/** `all`: the chat before this message, oldest first. */
export async function botTurn(o: {
  shop: string; message: string; all: BotMessage[]; orderSoFar: SellerOrder; info: BotInfo; products: BotProduct[]; handoff: string[]; ai: BotAi;
}): Promise<BotTurn> {
  const { shop, message, all, orderSoFar, info, products, handoff, ai } = o;
  const history = all.slice(-14);
  const before = groundOrder(readOrder(orderSoFar), [...all, { from: "buyer", text: message }], info, products, readOrder(orderSoFar).items);
  let usage: Usage | null = null;
  let usedAi = false;
  const done = (by: "rules" | "ai" | "person", text: string, note?: string, kept = before, stage?: SellerStage): BotTurn => {
    // A finished order changes only together with a new summary, never behind one the buyer already said yes to.
    const order = !stage && stageOf(before, all) === "done" ? before : kept;
    return {
      by, text, note, usedAi, cost: usage ? replyCostPesos(usage) : 0, order, missing: missingFrom(order), total: orderTotal(order, products), stage: stage ?? stageOf(order, all),
    };
  };

  const yes = yesTurn({ order: before, message, history: all, info, products });
  if (yes) return done("rules", yes.text, undefined, yes.order, yes.stage);

  const started = before.items.length > 0 && stageOf(before, all) !== "done";
  const ask = { message, history, info, products, handoff, selling: started ? "order" as const : info.style === "ai" ? "talk" as const : undefined };
  const rules: BotReply = answerBuyer(ask);
  const known = () => { const t = answerParts(ask); return t ? `${t}\n` : ""; };
  if (rules.by === "person" && !rules.missing) return done("person", (rules.why === "a health question" ? known() : "") + rules.text, `Reason: ${rules.why}.`);
  if (rules.by === "rules" && (rules.fixed || info.style === "saver")) return done("rules", rules.text);
  /** The AI could not be used: the shop's own answer when there is one, else a person. */
  const without = (why: string, order = before) =>
    rules.by === "rules" ? done("rules", rules.text, why, order)
      : done("person", askPerson(message), rules.by === "person" && rules.missing ? `Add ${rules.missing.join(" and ")}, and the bot can answer this by itself.` : why, order);
  // "COD po" while ordering is their choice, not a question the shop has not answered.
  if (rules.by === "person" && !(started && !/\?|\bba\b/i.test(message))) return without("");
  if (!ai.on) return without("The AI is not switched on for this site.");

  const labels = HANDOFF_TOPICS.filter((h) => handoff.includes(h.key)).map((h) => h.label.toLowerCase());
  const talk = conversationText([...history, { from: "buyer" as const, text: message }].map((m) => ({ direction: m.from === "buyer" ? "in" as const : "out" as const, body: m.text })));
  const facts = botFacts({ message, history, info, products });
  /** Why a reply may not be sent; null when it may. */
  const problem = (reply: string, order: SellerOrder) =>
    !amountsAreReal(withoutDetails(reply, order), talk, info, products) ? "it gave an amount or promo that is not in your shop"
      : !claimsAreOurs(reply, info, products) ? "it made a claim you did not write" : null;
  let order = before;
  try {
    let bad = "";
    // One more try when a reply cannot be sent: cheaper than losing the buyer to a wait.
    for (let i = 0; i < 2; i++) {
      const raw = await ai.guard(async () => {
        usedAi = true;
        const r = await ai.ask(sellerSystem({ shop, handoff: labels }), sellerPrompt({ facts, talk, order: before, fix: bad ? `${bad}.` : undefined }), SELLER_SCHEMA);
        usage = { ...r.usage, input_tokens: r.usage.input_tokens + (usage?.input_tokens ?? 0), output_tokens: r.usage.output_tokens + (usage?.output_tokens ?? 0) };
        return r;
      });
      const out = readSellerOut(raw);
      if (!out) { bad = "it was not complete"; continue; }
      const turn = sellerTurn({ out, before, message, history: all, info, products });
      order = turn.order;
      // An order that is now complete gets its summary, even when the AI also wanted a person.
      const ordered = turn.written === "verity" && turn.stage === "confirm" && !/\?|\bba\b/i.test(message) && JSON.stringify(order) !== JSON.stringify(before);
      if (out.handoff && !ordered) {
        // The part it can answer goes out now; the rest waits for a person.
        const part = out.reply && !speaksForVerity(out.reply) && !/\bteam\b|sandali|one moment/i.test(out.reply) && !problem(out.reply, order) ? `${out.reply}\n` : known();
        return done("person", part + askPerson(message), "The AI passed this to your team.", order);
      }
      if (out.handoff) return done("person", turn.text, "The AI also asked for a person: read this message.", order, turn.stage);
      if (turn.written === "verity") return done("ai", turn.text, undefined, order, turn.stage);
      bad = turn.text ? problem(turn.text, order) ?? "" : "it was empty";
      if (!bad) return done("ai", turn.text, undefined, order);
    }
    return without(`The AI's reply was not sent: ${bad}.`, order);
  } catch (e) {
    if (e instanceof AgentBlocked) return without(e.message, order);
    const why = e instanceof Error ? e.message : "";
    console.error("verity bot: AI call failed:", why.slice(0, 80)); // a status or a timeout, never the chat
    return { ...without(why.endsWith(" 429") ? "The AI reached its limit for now." : "The AI is busy right now.", order), aiFailed: true };
  }
}
