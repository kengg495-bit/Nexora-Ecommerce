"use server";

import { revalidatePath } from "next/cache";
import { CAN_WRITE, MANAGES, requireMembership } from "@/lib/auth";
import { HANDOFF_TOPICS } from "@/lib/ai/agents";
import { chatText } from "@/lib/ai/chatModel";
import { conversationText, responderSystem } from "@/lib/ai/chatResponder";
import { aiEnabled } from "@/lib/ai/readOrder";
import { AgentBlocked, runAgent } from "@/lib/ai/runner";
import { amountsAreReal, answerBuyer, askPerson, botFacts, readBotInfo, type BotInfo, type BotMessage, type BotReply } from "@/lib/shopBot";
import type { FormState } from "@/components/FormMessage";

export async function saveBotInfo(businessId: string, input: BotInfo): Promise<FormState> {
  const { supabase, role, business } = await requireMembership(businessId);
  if (!MANAGES.includes(role)) return { error: "Only the owner or an admin can change these." };
  const { error } = await supabase.from("businesses").update({ bot_info: readBotInfo(input) }).eq("id", business.id);
  if (error) return { error: "Could not save. Please try again." };
  revalidatePath(`/b/${business.id}/bot`);
  return { message: "Saved. The bot uses these now." };
}

/** `usedAi`: the AI was asked, even when its reply was then held back. */
export type BotAnswer = { ok: true; by: "rules" | "ai" | "person"; usedAi: boolean; text: string; note?: string } | { ok: false; error: string };

/** The test chat. Nothing is saved and nothing reaches a real buyer. */
export async function askBot(businessId: string, input: string, chat: BotMessage[]): Promise<BotAnswer> {
  const { supabase, role, job, business } = await requireMembership(businessId);
  if (!CAN_WRITE.includes(role) || job === "creative") return { ok: false, error: "Your role cannot use the test chat." };
  const message = String(input ?? "").trim().slice(0, 500);
  if (!message) return { ok: false, error: "Type a message first." };
  const history: BotMessage[] = (Array.isArray(chat) ? chat : []).slice(-12)
    .map((m) => ({ from: m?.from === "buyer" ? "buyer" : "shop", text: String(m?.text ?? "").slice(0, 600) }));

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

  const reply: BotReply = answerBuyer({ message, history, info, products, handoff });
  if (reply.by === "rules") return { ok: true, usedAi: false, ...reply };
  if (reply.by === "person") {
    return { ok: true, by: "person", usedAi: false, text: reply.text, note: reply.missing ? `Add ${reply.missing.join(" and ")}, and the bot can answer this by itself.` : `Reason: ${reply.why}.` };
  }

  const person = (note: string, usedAi = false): BotAnswer => ({ ok: true, by: "person", usedAi, text: askPerson(message), note });
  if (!aiEnabled()) return person("The bot was not sure, and the AI is not switched on for this site.");
  const labels = HANDOFF_TOPICS.filter((h) => handoff.includes(h.key)).map((h) => h.label.toLowerCase());
  const talk = conversationText([...history, { from: "buyer" as const, text: message }].map((m) => ({ direction: m.from === "buyer" ? "in" as const : "out" as const, body: m.text })));
  try {
    const text = await runAgent({ supabase, businessId: business.id, plan: business.plan, agent: "chat_responder" }, () =>
      chatText(
        `${responderSystem({ shop: business.name, handoff: labels })}\nThis replaces the rules above about checking and team members: whenever the facts do not answer the buyer, or a team member should handle it, reply with only this word: HANDOFF`,
        `${botFacts({ message, history, info, products })}\n\nChat so far:\n${talk}\n\nWrite the shop's next reply.`,
      ));
    if (/\bhandoff\b|team member/i.test(text)) return person("The AI could not answer this from your shop's facts.", true);
    if (!amountsAreReal(text, talk, info, products)) return person("The AI gave an amount that is not in your shop, so the bot did not send it.", true);
    return { ok: true, by: "ai", usedAi: true, text };
  } catch (e) {
    return e instanceof AgentBlocked ? person(e.message) : person("The AI is busy right now.", true);
  }
}
