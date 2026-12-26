"use server";

import { revalidatePath } from "next/cache";
import { CAN_WRITE, MANAGES, requireMembership } from "@/lib/auth";
import { HANDOFF_TOPICS } from "@/lib/ai/agents";
import { chatJson } from "@/lib/ai/chatModel";
import { conversationText } from "@/lib/ai/chatResponder";
import { aiEnabled } from "@/lib/ai/readOrder";
import { AgentBlocked, runAgent, type Usage } from "@/lib/ai/runner";
import {
  claimsAreOurs, groundOrder, missingFrom, orderTotal, readOrder, readSellerOut, replyCostPesos, SELLER_SCHEMA, sellerPrompt, sellerSystem, sellerTurn,
  speaksForVerity, stageOf, withoutDetails, yesTurn,
  type SellerOrder, type SellerStage,
} from "@/lib/ai/seller";
import { amountsAreReal, answerBuyer, answerParts, askPerson, botFacts, readBotInfo, type BotInfo, type BotMessage, type BotReply } from "@/lib/shopBot";
import type { FormState } from "@/components/FormMessage";
import { draftFromChat } from "@/lib/chatOrder";
import { saveEncodedOrder, type SaveResult } from "../orders/new/actions";

export async function saveBotInfo(businessId: string, input: BotInfo): Promise<FormState> {
  const { supabase, role, business } = await requireMembership(businessId);
  if (!MANAGES.includes(role)) return { error: "Only the owner or an admin can change these." };
  const { error } = await supabase.from("businesses").update({ bot_info: readBotInfo(input) }).eq("id", business.id);
  if (error) return { error: "Could not save. Please try again." };
  revalidatePath(`/b/${business.id}/bot`);
  return { message: "Saved. The bot uses these now." };
}

/** `usedAi`: the AI was asked, even when its reply was then held back. `cost`: pesos at paid AI prices. */
export type BotAnswer =
  | { ok: true; by: "rules" | "ai" | "person"; usedAi: boolean; cost: number; text: string; note?: string; order: SellerOrder; missing: string[]; total: number; stage: SellerStage }
  | { ok: false; error: string };

/** The test chat. Nothing is saved and nothing reaches a real buyer. */
export async function askBot(businessId: string, input: string, chat: BotMessage[], orderSoFar: SellerOrder): Promise<BotAnswer> {
  const { supabase, role, job, business } = await requireMembership(businessId);
  if (!CAN_WRITE.includes(role) || job === "creative") return { ok: false, error: "Your role cannot use the test chat." };
  const message = String(input ?? "").trim().slice(0, 500);
  if (!message) return { ok: false, error: "Type a message first." };
  const all: BotMessage[] = (Array.isArray(chat) ? chat : []).slice(-60)
    .map((m) => ({ from: m?.from === "buyer" ? "buyer" : "shop", text: String(m?.text ?? "").slice(0, 900) }));
  const history = all.slice(-14);

  const [biz, list] = await Promise.all([
    supabase.from("businesses").select("bot_info, ai_handoff").eq("id", business.id).single(),
    supabase.from("products").select("name, selling_price_centavos, stock_tracked, stock_on_hand").eq("business_id", business.id).eq("is_active", true).order("name").limit(1000),
  ]);
  if (biz.error || list.error) return { ok: false, error: "Could not read your shop's answers. Please try again." };
  const info = readBotInfo(biz.data.bot_info);
  const handoff = (biz.data.ai_handoff as string[] | null) ?? [];
  const products = list.data.map((p) => ({
    name: p.name as string, price_centavos: Number(p.selling_price_centavos) || null, in_stock: p.stock_tracked ? Number(p.stock_on_hand) > 0 : null,
  }));

  const before = groundOrder(readOrder(orderSoFar), [...all, { from: "buyer", text: message }], info, products, readOrder(orderSoFar).items);
  let usage: Usage | null = null;
  let usedAi = false;
  const done = (by: "rules" | "ai" | "person", text: string, note?: string, kept = before, stage?: SellerStage): BotAnswer => {
    // A finished order changes only together with a new summary, never behind one the buyer already said yes to.
    const order = !stage && stageOf(before, all) === "done" ? before : kept;
    return {
      ok: true, by, text, note, usedAi, cost: usage ? replyCostPesos(usage) : 0, order, missing: missingFrom(order), total: orderTotal(order, products), stage: stage ?? stageOf(order, all),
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
  if (!aiEnabled()) return without("The AI is not switched on for this site.");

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
      const raw = await runAgent({ supabase, businessId: business.id, plan: business.plan, agent: "chat_responder" }, async () => {
        usedAi = true;
        const r = await chatJson(sellerSystem({ shop: business.name, handoff: labels }), sellerPrompt({ facts, talk, order: before, fix: bad ? `${bad}.` : undefined }), SELLER_SCHEMA);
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
    return without(why.endsWith(" 429") ? "The AI reached its limit for now." : "The AI is busy right now.", order);
  }
}

/** Saves the finished chat order through the same checks as "Encode an order". Only when a person presses Save. */
export async function saveChatOrder(businessId: string, input: SellerOrder, checked: { fee: string; city: string; province: string }, shownTotal: number, confirmDuplicate: boolean): Promise<SaveResult> {
  const { supabase, role, job, business } = await requireMembership(businessId);
  if (!CAN_WRITE.includes(role) || job === "creative") return { ok: false, error: "Your role cannot save orders." };
  const text = (v: unknown) => String(v ?? "").trim().slice(0, 100);
  const [fee, city, province] = [text(checked?.fee), text(checked?.city), text(checked?.province)];
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(fee)) return { ok: false, error: "Enter the shipping fee, or 0 when it is free." };
  if (!city || !province) return { ok: false, error: "Enter the city or town, and the province." };
  const { data, error } = await supabase.from("products").select("id, name, selling_price_centavos").eq("business_id", business.id).eq("is_active", true).order("name").limit(1000);
  if (error) return { ok: false, error: "Could not read your products. Please try again." };
  const made = draftFromChat(readOrder(input), data.map((p) => ({ id: p.id as string, name: p.name as string, price: Number(p.selling_price_centavos) || 0 })), { fee, city, province });
  if ("error" in made) return { ok: false, error: made.error };
  if (made.total !== shownTotal) return { ok: false, error: "A price changed since this chat. Check with the buyer, then start over." };
  return saveEncodedOrder(business.id, made.draft, confirmDuplicate === true);
}
