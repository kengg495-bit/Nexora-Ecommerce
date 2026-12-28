"use server";

import { revalidatePath } from "next/cache";
import { CAN_WRITE, MANAGES, requireMembership } from "@/lib/auth";
import { chatJson } from "@/lib/ai/chatModel";
import { aiEnabled } from "@/lib/ai/readOrder";
import { runAgent } from "@/lib/ai/runner";
import { readOrder, type SellerOrder } from "@/lib/ai/seller";
import { botProducts, botTurn, type BotTurn } from "@/lib/ai/sellerBot";
import { readBotInfo, type BotInfo, type BotMessage } from "@/lib/shopBot";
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

/** Auto-reply on the shop's connected Pages: on or off, and the most the AI may cost in a month. */
export async function saveBotAuto(businessId: string, on: boolean, budget: string): Promise<FormState> {
  const { supabase, role, business } = await requireMembership(businessId);
  if (!MANAGES.includes(role)) return { error: "Only the owner or an admin can change this." };
  const pesos = String(budget ?? "").trim();
  if (!/^\d{1,6}$/.test(pesos) || Number(pesos) > 100_000) return { error: "Enter the monthly budget in whole pesos, up to 100,000." };
  const { error } = await supabase.from("businesses").update({ bot_auto: on === true, bot_budget_centavos: Number(pesos) * 100 }).eq("id", business.id);
  if (error) return { error: "Could not save. Please try again." };
  revalidatePath(`/b/${business.id}/bot`);
  return { message: on ? "Saved. The bot answers new buyer messages now." : "Saved. The bot does not answer buyers." };
}

export type BotAnswer = ({ ok: true } & BotTurn) | { ok: false; error: string };

/** The test chat. Nothing is saved and nothing reaches a real buyer. */
export async function askBot(businessId: string, input: string, chat: BotMessage[], orderSoFar: SellerOrder): Promise<BotAnswer> {
  const { supabase, role, job, business } = await requireMembership(businessId);
  if (!CAN_WRITE.includes(role) || job === "creative") return { ok: false, error: "Your role cannot use the test chat." };
  const message = String(input ?? "").trim().slice(0, 500);
  if (!message) return { ok: false, error: "Type a message first." };
  const all: BotMessage[] = (Array.isArray(chat) ? chat : []).slice(-60)
    .map((m) => ({ from: m?.from === "buyer" ? "buyer" : "shop", text: String(m?.text ?? "").slice(0, 900) }));

  const [biz, list] = await Promise.all([
    supabase.from("businesses").select("bot_info, ai_handoff").eq("id", business.id).single(),
    supabase.from("products").select("name, selling_price_centavos, stock_tracked, stock_on_hand").eq("business_id", business.id).eq("is_active", true).order("name").limit(1000),
  ]);
  if (biz.error || list.error) return { ok: false, error: "Could not read your shop's answers. Please try again." };
  const info = readBotInfo(biz.data.bot_info);
  const handoff = (biz.data.ai_handoff as string[] | null) ?? [];
  const products = botProducts(list.data);

  const turn = await botTurn({
    shop: business.name, message, all, orderSoFar, info, products, handoff,
    ai: { on: aiEnabled(), ask: chatJson, guard: (work) => runAgent({ supabase, businessId: business.id, plan: business.plan, agent: "chat_responder" }, work) },
  });
  return { ok: true, ...turn };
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
