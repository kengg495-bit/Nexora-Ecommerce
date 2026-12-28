// Meta's webhook for Messenger and Instagram messages (docs/META_INBOX_PLAN.md).
// GET answers Meta's one-time check. POST files each message under the buyer's thread. Anything without
// Meta's signature is refused. Messages are saved BEFORE the ok: when saving fails, Meta gets an error and
// sends them again (a message already saved is skipped). The name lookup and the bot's
// answer (lib/ai/autoReply.ts) come after the reply.
import { after } from "next/server";
import { runBot } from "@/lib/ai/autoReply";
import { adminDb, buyerName, connectionToken } from "@/lib/meta/graph";
import { neverSaves, parseWebhook, verifyChallenge, verifySignature, type InboxEvent } from "@/lib/meta/webhook";

export const dynamic = "force-dynamic";
export const maxDuration = 300; // the bot gathers quick messages and may wait for a busy AI

export async function GET(request: Request) {
  const challenge = verifyChallenge(new URL(request.url).searchParams, process.env.META_VERIFY_TOKEN ?? "");
  if (challenge === null) return new Response("not allowed", { status: 403 });
  return new Response(challenge, { status: 200, headers: { "content-type": "text/plain" } });
}

export async function POST(request: Request) {
  const raw = await request.text();
  if (raw.length > 1_000_000) return new Response("too large", { status: 413 });
  if (!verifySignature(raw, request.headers.get("x-hub-signature-256"), process.env.META_APP_SECRET ?? "")) {
    return new Response("bad signature", { status: 401 });
  }
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("bad body", { status: 400 });
  }
  const events = parseWebhook(body);
  if (!events.length) return new Response("ok");
  if (!process.env.SUPABASE_SECRET_KEY) return new Response("not ready", { status: 503 });

  const db = adminDb();
  const nameless: { event: InboxEvent; threadId: string; connectionId: string }[] = [];
  const queued: string[] = [];
  let failed = false;
  for (const e of events) {
    const { data, error } = await db.rpc("inbox_record_message", {
      p_platform: e.platform, p_account_id: e.accountId, p_customer_id: e.customerId, p_direction: e.direction,
      p_external_id: e.externalId, p_body: e.text, p_attachments: e.attachments, p_at: e.at.toISOString(),
    });
    if (error) {
      console.error("inbox: could not file a message", error.code, error.message);
      if (neverSaves(error.code)) continue; // sending it again would fail the same way and hold up the rest
      failed = true;
      break;
    }
    const r = data as { filed: boolean; thread_id?: string; has_name?: boolean; connection_id?: string; queued?: boolean };
    if (r.queued && r.thread_id) queued.push(r.thread_id);
    if (r.filed && r.thread_id && r.connection_id && !r.has_name && e.direction === "in") {
      nameless.push({ event: e, threadId: r.thread_id, connectionId: r.connection_id });
    }
  }

  // The first time a buyer writes, look up their name once.
  if (nameless.length) after(async () => {
    for (const { event: e, threadId, connectionId } of nameless) {
      try {
        const token = await connectionToken(db, connectionId);
        const name = token ? await buyerName(e.platform, e.customerId, token) : null;
        if (name) await db.from("inbox_threads").update({ customer_name: name }).eq("id", threadId).is("customer_name", null);
      } catch {
        // The thread still works without a name.
      }
    }
  });
  if (queued.length) after(() => runBot(db, queued));
  return failed ? new Response("not saved, send again", { status: 500 }) : new Response("ok");
}
