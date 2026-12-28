import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AgentBlocked } from "@/lib/ai/agents";
import { chatJson } from "@/lib/ai/chatModel";
import { aiEnabled } from "@/lib/ai/readOrder";
import { readOrder } from "@/lib/ai/seller";
import { botProducts, botTurn, type BotTurn } from "@/lib/ai/sellerBot";
import { sendFailure, sentAlready, waiting, type QueueMessage } from "@/lib/botQueue";
import { connectionToken, GraphError, sendText } from "@/lib/meta/graph";
import { askPerson, readBotInfo } from "@/lib/shopBot";

// The worker that answers real buyers (supabase/migrations/20261231000001_bot_auto_reply.sql has the queue).
// One round: take the job, read the chat, decide with the same brain as the test chat, check again, send, file.
// A reply is marked as on its way before it leaves. When the server stops right there, nobody can know if the
// buyer got it, so it is never sent again: a person is asked to look.

type Job = { thread_id: string; business_id: string; lock_id: string; version: number; tries: number };
const GATHER = 4_500; // a little more than the wait in inbox_record_message
const MAX_TRIES = 5;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Answers these chats, then any other chat whose turn was missed. Runs after the webhook's reply, or from the job route. */
export async function runBot(db: SupabaseClient, threadIds: string[], budgetMs = 230_000) {
  const until = Date.now() + budgetMs;
  if (threadIds.length) await sleep(GATHER);
  await Promise.all([...new Set(threadIds)].map((id) => work(db, id, until)));
  let missed = 0;
  while (missed < 20 && Date.now() < until && (await work(db, null, until))) missed++;
  return missed;
}

/** Works on one chat until nothing waits there. False when there was no job to take. */
async function work(db: SupabaseClient, threadId: string | null, until: number) {
  let id = threadId;
  let took = false;
  while (Date.now() < until) {
    const { data, error } = await db.rpc("bot_claim_job", { p_thread: id });
    if (error) console.error("bot queue: could not take a job", error.code);
    if (error || !data) return took;
    const job = data as Job;
    took = true;
    id = job.thread_id;
    let wait: number | null;
    try {
      wait = await round(db, job);
    } catch (e) {
      console.error("bot queue: a round failed:", e instanceof Error ? e.message.slice(0, 80) : "unknown");
      wait = await finish(db, job, { p_retry: 15 }) ? 15_500 : null;
    }
    if (wait === null) return true;
    await sleep(wait);
  }
  return took;
}

/** Returns true when the job is still there. */
async function finish(db: SupabaseClient, job: Job, more: Record<string, unknown>) {
  const { data, error } = await db.rpc("bot_finish", { p_thread: job.thread_id, p_lock: job.lock_id, p_version: job.version, ...more });
  if (error) {
    console.error("bot queue: could not finish a job", error.code); // the lock runs out, then it is taken again
    return false;
  }
  return data === true;
}

/** One answer. Returns how long to wait before the next round in this chat, or null when it is done. */
async function round(db: SupabaseClient, job: Job): Promise<number | null> {
  const month = `${new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" }).slice(0, 7)}-01`;
  const [t, m, b, p, s, u] = await Promise.all([
    db.from("inbox_threads").select("external_user_id, connection_id, bot_order, bot_sending, channel_connections(platform, external_id, status)").eq("id", job.thread_id).single(),
    db.from("inbox_messages").select("id, direction, body, attachments, by_ai, sent_by, bot_done, created_at").eq("thread_id", job.thread_id).order("created_at", { ascending: false }).limit(60),
    db.from("businesses").select("name, bot_info, ai_handoff, bot_budget_centavos").eq("id", job.business_id).single(),
    db.from("products").select("name, selling_price_centavos, stock_tracked, stock_on_hand").eq("business_id", job.business_id).eq("is_active", true).order("name").limit(1000),
    db.from("ai_settings").select("mode").eq("business_id", job.business_id).eq("agent", "chat_responder").maybeSingle(),
    db.from("bot_usage").select("cost_micros").eq("business_id", job.business_id).eq("month", month).maybeSingle(),
  ]);
  const bad = [t, m, b, p, s, u].find((r) => r.error);
  if (bad?.error || !t.data || !b.data) throw new Error(`could not read the chat ${bad?.error?.code ?? ""}`);
  const thread = t.data;
  const shop = b.data;
  const conn = thread.channel_connections as unknown as { platform: string; external_id: string; status: string } | null;
  const rows = ((m.data ?? []) as QueueMessage[]).reverse();
  const { pending, all, text, hasFile } = waiting(rows);
  const ids = pending.map((x) => x.id);
  const next = async (more: Record<string, unknown>) => (await finish(db, job, { p_done: ids, ...more })) ? GATHER : null;

  if (thread.bot_sending) {
    const sent = sentAlready(thread.bot_sending, rows);
    if (!sent) return next({ p_needs: "The bot stopped while sending. Check if the buyer got a reply." });
    const answered = pending.filter((x) => x.created_at <= sent.created_at).map((x) => x.id);
    if (answered.length === ids.length) return next({});
    await finish(db, job, { p_retry: 0 }); // clears the mark
    const { error } = await db.from("inbox_messages").update({ bot_done: true }).in("id", answered);
    if (error) throw new Error("could not mark answered");
    return 500;
  }
  if (!pending.length) return next({});
  if (job.tries > MAX_TRIES) return next({ p_needs: "The bot tried several times and could not reply." });
  if (!conn || conn.status === "disconnected") return next({ p_needs: "This Page is no longer connected." });

  const info = readBotInfo(shop.bot_info);
  const spent = Number(u.data?.cost_micros ?? 0);
  let calls = 0;
  let turn: BotTurn | null = null;
  if (text) {
    turn = await botTurn({
      shop: shop.name, message: text, all, orderSoFar: readOrder(thread.bot_order), info, products: botProducts(p.data ?? []), handoff: (shop.ai_handoff as string[] | null) ?? [],
      ai: {
        on: aiEnabled(), ask: chatJson,
        guard: async (doIt) => {
          if (s.data?.mode === "off") throw new AgentBlocked("The Chat Responder is switched off in AI settings.");
          if (spent >= shop.bot_budget_centavos * 10_000) throw new AgentBlocked("This month's bot budget is used up.");
          calls++;
          return (await doIt()).result;
        },
      },
    });
  }
  const used = async (replies: number) => {
    if (!replies && !calls) return;
    const { error } = await db.rpc("bot_add_usage", { p_business: job.business_id, p_replies: replies, p_calls: calls, p_micros: Math.round((turn?.cost ?? 0) * 1_000_000) });
    if (error) console.error("bot queue: could not count usage", error.code);
    calls = 0;
  };
  // A busy AI gets another chance before the buyer is told to wait for a person.
  if (turn?.by === "person" && turn.aiFailed && job.tries < 3) {
    await used(0);
    return (await finish(db, job, { p_retry: 10 })) ? 10_500 : null;
  }

  const needs = [turn?.by === "person" ? turn.note || "The bot passed this to your team." : "", hasFile ? "The buyer sent a photo or file." : ""].filter(Boolean).join(" ") || null;
  const buyerSaid = all.filter((x) => x.from === "buyer").at(-1)?.text ?? "";
  const reply = (turn?.text ?? askPerson(buyerSaid)).trim();
  const result = { p_needs: needs, ...(turn ? { p_order: turn.order, p_order_done: turn.stage === "done" } : {}) };
  // "One moment, our team will reply" once is enough.
  if (!reply || (needs && all.filter((x) => x.from === "shop").at(-1)?.text.trim() === reply)) {
    await used(0);
    return next(result);
  }

  const token = await connectionToken(db, thread.connection_id);
  if (!token) return next({ p_needs: "This Page has no saved access. Connect it again." });
  const go = await db.rpc("bot_begin_send", { p_thread: job.thread_id, p_lock: job.lock_id, p_version: job.version, p_text: reply });
  if (go.error) throw new Error(`could not start sending ${go.error.code}`);
  if (go.data !== "go") {
    await used(0);
    if (go.data === "newer") return (await finish(db, job, { p_retry: 0 })) ? GATHER : null;
    return next(go.data === "closed" ? { p_needs: "Meta's 24 hours passed before the bot could reply." } : {});
  }

  let mid: string | null;
  try {
    mid = await sendText(token, thread.external_user_id, reply);
  } catch (e) {
    await used(0);
    const code = e instanceof GraphError ? e.code : null;
    const what = sendFailure(code);
    console.error("bot queue: Meta did not take a reply, code", code);
    if (what === "again") return (await finish(db, job, { p_retry: 20 })) ? 20_500 : null;
    if (code === 190) {
      await db.from("channel_connections").update({ status: "error", last_error: "Meta access expired. Connect the Page again." }).eq("id", thread.connection_id);
      return next({ p_needs: "Meta access for this Page expired. Connect the Page again." });
    }
    return next({ p_needs: what === "unsure" ? "The bot's reply may not have reached the buyer. Check the chat." : "Meta refused the bot's reply. Reply yourself." });
  }

  // Sent. From here on nothing may lead to a second send: a failure below only leaves the "sending" mark.
  await used(1);
  const filed = await db.rpc("inbox_record_message", {
    p_platform: conn.platform, p_account_id: conn.external_id, p_customer_id: thread.external_user_id, p_direction: "out",
    p_external_id: mid ?? "", p_body: reply, p_attachments: [], p_at: new Date().toISOString(), p_by_ai: true,
  });
  if (filed.error) console.error("bot queue: could not file the bot's reply", filed.error.code);
  return next(result);
}
