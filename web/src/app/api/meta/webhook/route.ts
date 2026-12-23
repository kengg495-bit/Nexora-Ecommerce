// Meta's webhook for Messenger and Instagram messages (docs/META_INBOX_PLAN.md).
// GET answers Meta's one-time check. POST files each message under the buyer's thread. Anything without
// Meta's signature is refused. Meta wants a quick answer, so filing happens right after the reply.
import { after } from "next/server";
import { adminDb, buyerName, connectionToken } from "@/lib/meta/graph";
import { parseWebhook, verifyChallenge, verifySignature } from "@/lib/meta/webhook";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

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
  if (!events.length || !process.env.SUPABASE_SECRET_KEY) return new Response("ok");

  after(async () => {
    const db = adminDb();
    for (const e of events) {
      const { data, error } = await db.rpc("inbox_record_message", {
        p_platform: e.platform, p_account_id: e.accountId, p_customer_id: e.customerId, p_direction: e.direction,
        p_external_id: e.externalId, p_body: e.text, p_attachments: e.attachments, p_at: e.at.toISOString(),
      });
      if (error) {
        console.error("inbox: could not file a message", error.message);
        continue;
      }
      const r = data as { filed: boolean; thread_id?: string; has_name?: boolean; connection_id?: string };
      // The first time a buyer writes, look up their name once.
      if (r.filed && r.thread_id && r.connection_id && !r.has_name && e.direction === "in") {
        try {
          const token = await connectionToken(db, r.connection_id);
          const name = token ? await buyerName(e.platform, e.customerId, token) : null;
          if (name) await db.from("inbox_threads").update({ customer_name: name }).eq("id", r.thread_id).is("customer_name", null);
        } catch {
          // The thread still works without a name.
        }
      }
    }
  });
  return new Response("ok");
}
