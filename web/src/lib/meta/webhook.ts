// Meta webhooks (Messenger and Instagram): checking Meta's signature and turning a delivery into
// plain events. Pure functions only, so they can be tested without Meta.
import { createHmac, timingSafeEqual } from "node:crypto";

export type Platform = "facebook" | "instagram";

export type InboxEvent = {
  platform: Platform;
  /** The connected account the message belongs to: the Page ID, or the Instagram account ID. */
  accountId: string;
  /** The buyer's ID for that account. */
  customerId: string;
  direction: "in" | "out";
  externalId: string;
  text: string;
  attachments: { type: string; url: string | null }[];
  at: Date;
};

/** True when the X-Hub-Signature-256 header is Meta's HMAC of the exact body with the app secret. */
export function verifySignature(rawBody: string, header: string | null, appSecret: string) {
  if (!appSecret || !header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody, "utf8").digest();
  let given: Buffer;
  try {
    given = Buffer.from(header.slice(7), "hex");
  } catch {
    return false;
  }
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** The answer to Meta's "is this your webhook?" check, or null when it is not for us. */
export function verifyChallenge(params: URLSearchParams, verifyToken: string) {
  if (!verifyToken) return null;
  if (params.get("hub.mode") !== "subscribe" || params.get("hub.verify_token") !== verifyToken) return null;
  return params.get("hub.challenge");
}

/** Text the database can hold: no NUL character and no half of an emoji. */
const clean = (s: unknown) => String(s ?? "").slice(0, 4000).replace(/[\0\p{Surrogate}]/gu, "");

/** True when the database refused the message itself (bad data), so saving it again can never work. */
export const neverSaves = (code: string | undefined) => /^(22|23)|^(P0001|PGRST102)$/.test(code ?? "");

type RawMessaging = {
  sender?: { id?: string };
  recipient?: { id?: string };
  timestamp?: number;
  message?: {
    mid?: string;
    text?: string;
    is_echo?: boolean;
    is_deleted?: boolean;
    attachments?: { type?: string; payload?: { url?: string } }[];
  };
  postback?: { mid?: string; title?: string; payload?: string };
};

/**
 * Every message in one webhook delivery. Echoes (messages the Page sent, from Verity or from Meta's own
 * inbox) come back as "out" so the thread shows both sides. Reads, reactions and deletions are skipped.
 */
export function parseWebhook(body: unknown): InboxEvent[] {
  const b = body as { object?: string; entry?: { id?: string; messaging?: RawMessaging[] }[] };
  const platform: Platform | null = b?.object === "page" ? "facebook" : b?.object === "instagram" ? "instagram" : null;
  if (!platform || !Array.isArray(b.entry)) return [];
  const out: InboxEvent[] = [];
  for (const entry of b.entry) {
    const accountId = String(entry?.id ?? "");
    if (!accountId || !Array.isArray(entry.messaging)) continue;
    for (const m of entry.messaging) {
      const sender = String(m?.sender?.id ?? "");
      const recipient = String(m?.recipient?.id ?? "");
      const sent = new Date(typeof m?.timestamp === "number" ? m.timestamp : NaN);
      const at = Number.isNaN(sent.getTime()) ? new Date() : sent;
      if (m?.message && !m.message.is_deleted && m.message.mid) {
        const echo = Boolean(m.message.is_echo) || sender === accountId;
        const customerId = echo ? recipient : sender;
        if (!customerId) continue;
        const attachments = (m.message.attachments ?? []).slice(0, 10).map((a) => ({
          type: String(a?.type ?? "file").slice(0, 20),
          url: typeof a?.payload?.url === "string" && /^https:\/\//.test(a.payload.url) ? a.payload.url.slice(0, 1000) : null,
        }));
        out.push({
          platform, accountId, customerId, direction: echo ? "out" : "in", externalId: m.message.mid.slice(0, 200),
          text: clean(m.message.text), attachments, at,
        });
      } else if (m?.postback && sender && sender !== accountId) {
        // A button the buyer pressed: shown as what the button said.
        out.push({
          platform, accountId, customerId: sender, direction: "in",
          externalId: String(m.postback.mid ?? `postback.${sender}.${at.getTime()}`).slice(0, 200),
          text: clean(m.postback.title ?? m.postback.payload), attachments: [], at,
        });
      }
    }
  }
  return out;
}

const HOUR = 3_600_000;

/**
 * Meta lets a Page reply freely only within 24 hours of the buyer's last message.
 * Returns how long is left, and a short label for the inbox.
 */
export function replyWindow(lastInboundAt: string | Date | null, now = new Date()) {
  if (!lastInboundAt) return { open: false, msLeft: 0, label: "Wait for the buyer to message first" };
  const left = new Date(lastInboundAt).getTime() + 24 * HOUR - now.getTime();
  if (left <= 0) return { open: false, msLeft: 0, label: "Reply window closed (over 24 hours since the buyer's last message)" };
  const h = Math.floor(left / HOUR);
  const m = Math.max(1, Math.floor((left % HOUR) / 60_000));
  return { open: true, msLeft: left, label: h >= 1 ? `${h}h left to reply` : `${m} min left to reply` };
}
