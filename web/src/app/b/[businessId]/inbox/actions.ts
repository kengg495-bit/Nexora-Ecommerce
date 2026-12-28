"use server";

import { revalidatePath } from "next/cache";
import { CAN_WRITE, MANAGES, requireMembership } from "@/lib/auth";
import { HANDOFF_TOPICS } from "@/lib/ai/agents";
import { chatText } from "@/lib/ai/chatModel";
import { conversationText, responderFacts, responderSystem, type ResponderMessage } from "@/lib/ai/chatResponder";
import { aiEnabled } from "@/lib/ai/readOrder";
import { AgentBlocked, runAgent } from "@/lib/ai/runner";
import { adminDb, connectionToken, GraphError, metaMissing, sendText } from "@/lib/meta/graph";
import { replyWindow } from "@/lib/meta/webhook";
import { orderTotal, readOrder } from "@/lib/ai/seller";
import { botProducts } from "@/lib/ai/sellerBot";
import { orderMark, savingMark } from "@/lib/botQueue";
import { saveChatOrder } from "../bot/actions";
import type { SaveResult } from "../orders/new/actions";

// The Inbox. Reads run as the signed-in person (row security decides). Sending needs the Page's token,
// which only the server can read, so it happens with the server's own client after the checks here.

export type InboxResult = { ok: true; text?: string } | { ok: false; error: string };
const UUID = /^[0-9a-f-]{36}$/;

async function thread(businessId: string, threadId: string) {
  const m = await requireMembership(businessId);
  if (!UUID.test(threadId)) return { m, t: null };
  const { data: t } = await m.supabase.from("inbox_threads")
    .select("id, connection_id, external_user_id, last_inbound_at, channel_connections(platform, status)")
    .eq("id", threadId).eq("business_id", m.business.id).maybeSingle();
  return { m, t };
}

/** Sends a reply to the buyer as the Page. */
export async function sendInboxReply(businessId: string, threadId: string, input: string, byAi = false): Promise<InboxResult> {
  const { m, t } = await thread(businessId, threadId);
  if (!CAN_WRITE.includes(m.role)) return { ok: false, error: "Your role can read chats but not reply." };
  if (!t) return { ok: false, error: "This chat was not found." };
  const text = String(input ?? "").trim().slice(0, 2000);
  if (!text) return { ok: false, error: "Type a reply first." };
  const conn = t.channel_connections as unknown as { platform: string; status: string } | null;
  if (!conn || conn.status === "disconnected") return { ok: false, error: "This Page is no longer connected. Connect it again to reply." };
  const w = replyWindow(t.last_inbound_at);
  if (!w.open) return { ok: false, error: `${w.label}. Meta only allows a reply within 24 hours of the buyer's last message; wait for the buyer to message again.` };
  if (metaMissing().length) return { ok: false, error: "The inbox is not switched on yet (Meta settings are missing)." };

  const db = adminDb();
  try {
    const token = await connectionToken(db, t.connection_id);
    if (!token) return { ok: false, error: "This Page has no saved access. Connect it again." };
    // Quiet the bot before this leaves, so the buyer never gets two answers.
    const quiet = await db.rpc("bot_pause", { p_thread: t.id });
    if (quiet.error) return { ok: false, error: "Could not send. Please try again." };
    const mid = await sendText(token, t.external_user_id, text);
    const { data: acct } = await db.from("channel_connections").select("platform, external_id").eq("id", t.connection_id).single();
    await db.rpc("inbox_record_message", {
      p_platform: acct!.platform, p_account_id: acct!.external_id, p_customer_id: t.external_user_id, p_direction: "out",
      p_external_id: mid ?? "", p_body: text, p_attachments: [], p_at: new Date().toISOString(), p_sent_by: m.user.id, p_by_ai: byAi,
    });
  } catch (e) {
    if (e instanceof GraphError) {
      if (e.code === 190) {
        await db.from("channel_connections").update({ status: "error", last_error: "Meta access expired. Connect the Page again." }).eq("id", t.connection_id);
        return { ok: false, error: "Meta access for this Page expired. An owner or admin should press Connect Facebook Page again." };
      }
      return { ok: false, error: `Meta did not send it: ${e.message}` };
    }
    return { ok: false, error: "Could not send. Please try again." };
  }
  revalidatePath(`/b/${m.business.id}/inbox`);
  return { ok: true };
}

/** The Chat Responder drafts a reply from the chat and the shop's own products. A person sends it. */
export async function draftInboxReply(businessId: string, threadId: string): Promise<InboxResult> {
  const { m, t } = await thread(businessId, threadId);
  if (!CAN_WRITE.includes(m.role)) return { ok: false, error: "Your role can read chats but not reply." };
  if (!t) return { ok: false, error: "This chat was not found." };
  if (!aiEnabled()) return { ok: false, error: "The AI is not switched on for this site yet." };
  const sb = m.supabase;
  const [{ data: msgs }, { data: products }, { data: biz }] = await Promise.all([
    sb.from("inbox_messages").select("direction, body, attachments").eq("thread_id", t.id).order("created_at", { ascending: false }).limit(14),
    sb.from("products").select("name, selling_price_centavos, stock_tracked, stock_on_hand").eq("business_id", m.business.id).eq("is_active", true).order("name").limit(60),
    sb.from("businesses").select("ai_handoff").eq("id", m.business.id).single(),
  ]);
  const history = ((msgs ?? []) as ResponderMessage[]).reverse();
  if (!history.some((x) => x.direction === "in")) return { ok: false, error: "The buyer has not written anything yet." };
  const handoff = HANDOFF_TOPICS.filter((h) => ((biz?.ai_handoff as string[] | null) ?? []).includes(h.key)).map((h) => h.label.toLowerCase());
  const facts = responderFacts((products ?? []).map((p) => ({
    name: p.name, price_centavos: Number(p.selling_price_centavos) || null,
    in_stock: p.stock_tracked ? Number(p.stock_on_hand) > 0 : null,
  })));
  try {
    const text = await runAgent({ supabase: sb, businessId: m.business.id, plan: m.business.plan, agent: "chat_responder" }, () =>
      chatText(responderSystem({ shop: m.business.name, handoff }), `${facts}\n\nChat so far:\n${conversationText(history)}\n\nWrite the shop's next reply.`),
    );
    return text.trim() ? { ok: true, text: text.trim().slice(0, 2000) } : { ok: false, error: "The AI gave an empty answer. Try again." };
  } catch (e) {
    return { ok: false, error: e instanceof AgentBlocked ? e.message : "The AI is busy right now. Try again in a moment, or type the reply yourself." };
  }
}

/** Quiet the bot in one chat, or let it answer again from the buyer's next message. */
export async function setBotPaused(businessId: string, threadId: string, paused: boolean): Promise<InboxResult> {
  const { m, t } = await thread(businessId, threadId);
  if (!t || !CAN_WRITE.includes(m.role)) return { ok: false, error: "This chat was not found." };
  const { error } = await m.supabase.from("inbox_threads").update({ bot_paused_at: paused ? new Date().toISOString() : null, bot_needs: null }).eq("id", t.id);
  if (error) return { ok: false, error: "Could not change it. Please try again." };
  revalidatePath(`/b/${m.business.id}/inbox`);
  return { ok: true };
}

/** Saves the order the bot finished in this chat, once a person has checked it. The order is read from the chat, not the browser. */
export async function saveThreadOrder(businessId: string, threadId: string, checked: { fee: string; city: string; province: string }, shownTotal: number, anyway: boolean): Promise<SaveResult> {
  const { m, t } = await thread(businessId, threadId);
  if (!t || !CAN_WRITE.includes(m.role)) return { ok: false, error: "This chat was not found." };
  const [row, list] = await Promise.all([
    m.supabase.from("inbox_threads").select("bot_order, bot_order_done, bot_order_ref").eq("id", t.id).single(),
    m.supabase.from("products").select("name, selling_price_centavos, stock_tracked, stock_on_hand").eq("business_id", m.business.id).eq("is_active", true).order("name").limit(1000),
  ]);
  if (row.error || list.error) return { ok: false, error: "Could not read this chat's order. Please try again." };
  const ref = row.data.bot_order_ref as string | null;
  if (orderMark(ref).state === "saving") return { ok: false, error: "Someone is saving this order right now. Reload the page in a moment." };
  if (!row.data.bot_order_done || orderMark(ref).state === "saved") return { ok: false, error: "This order changed or is already saved. Reload the page." };
  const order = readOrder(row.data.bot_order);
  if (orderTotal(order, botProducts(list.data)) !== shownTotal) return { ok: false, error: "The order or a price changed. Reload the page and check it again." };
  // Mark it first: of two people pressing Save together, only one gets the mark. When the buyer changes the
  // order meanwhile, the bot removes the mark, and the changed order stays open to save.
  const db = adminDb();
  const mark = savingMark();
  const free = db.from("inbox_threads").update({ bot_order_ref: mark }).eq("id", t.id).eq("bot_order", JSON.stringify(row.data.bot_order));
  const taken = await (ref ? free.eq("bot_order_ref", ref) : free.is("bot_order_ref", null)).select("id");
  if (taken.error || !taken.data.length) return { ok: false, error: "This order changed or someone else is saving it. Reload the page." };
  let saved: string | null = null;
  try {
    const r = await saveChatOrder(m.business.id, order, checked, shownTotal, anyway);
    if (r.ok) saved = r.ref;
    return r;
  } finally {
    const { error } = await db.from("inbox_threads").update({ bot_order_ref: saved }).eq("id", t.id).eq("bot_order_ref", mark);
    if (error) console.error("inbox: could not mark the order as saved", error.code);
    if (saved) revalidatePath(`/b/${m.business.id}/inbox`);
  }
}

/** Done / open again. */
export async function setThreadStatus(businessId: string, threadId: string, status: "open" | "done"): Promise<InboxResult> {
  const { m, t } = await thread(businessId, threadId);
  if (!t || !CAN_WRITE.includes(m.role)) return { ok: false, error: "This chat was not found." };
  const { error } = await m.supabase.from("inbox_threads").update({ status, unread: 0, bot_needs: null, ...(status === "done" ? { bot_paused_at: null } : {}) }).eq("id", t.id);
  if (error) return { ok: false, error: "Could not change it. Please try again." };
  revalidatePath(`/b/${m.business.id}/inbox`);
  return { ok: true };
}

/** Stops filing a Page's messages and forgets its token. Old chats stay readable. */
export async function disconnectChannel(businessId: string, connectionId: string): Promise<InboxResult> {
  const m = await requireMembership(businessId);
  if (!MANAGES.includes(m.role)) return { ok: false, error: "Only an owner or admin can disconnect a Page." };
  if (!UUID.test(connectionId)) return { ok: false, error: "Not found." };
  const { data: c } = await m.supabase.from("channel_connections").select("id").eq("id", connectionId).eq("business_id", m.business.id).maybeSingle();
  if (!c) return { ok: false, error: "Not found." };
  const db = adminDb();
  await db.from("channel_tokens").delete().eq("connection_id", c.id);
  await db.from("channel_connections").update({ status: "disconnected" }).eq("id", c.id);
  revalidatePath(`/b/${m.business.id}/inbox`);
  return { ok: true };
}

/** Opening a chat marks it read. */
export async function markThreadRead(businessId: string, threadId: string): Promise<InboxResult> {
  const { m, t } = await thread(businessId, threadId);
  if (!t || !CAN_WRITE.includes(m.role)) return { ok: false, error: "Not found." };
  await m.supabase.from("inbox_threads").update({ unread: 0 }).eq("id", t.id).gt("unread", 0);
  return { ok: true };
}
