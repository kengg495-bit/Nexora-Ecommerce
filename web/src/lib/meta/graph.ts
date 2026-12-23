import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_URL } from "@/lib/env";
import { decryptToken } from "@/lib/meta/tokens";
import type { Platform } from "@/lib/meta/webhook";

// Talking to Meta's Graph API, and the server-only database client the webhook uses.
// META_GRAPH_URL lets the end-to-end test point everything at a fake Meta.

const VERSION = process.env.META_GRAPH_VERSION || "v23.0";
const GRAPH = (process.env.META_GRAPH_URL || "https://graph.facebook.com").replace(/\/$/, "");
const DIALOG = (process.env.META_DIALOG_URL || "https://www.facebook.com").replace(/\/$/, "");

export const META_SCOPES = [
  "pages_show_list", "pages_messaging", "pages_manage_metadata", "pages_read_engagement",
  "instagram_basic", "instagram_manage_messages", "business_management",
];

/** Which settings are missing for the inbox to work. Empty when it is switched on. */
export function metaMissing() {
  const need: [string, string | undefined][] = [
    ["META_APP_ID", process.env.META_APP_ID],
    ["META_APP_SECRET", process.env.META_APP_SECRET],
    ["META_VERIFY_TOKEN", process.env.META_VERIFY_TOKEN],
    ["TOKEN_ENCRYPTION_KEY", process.env.TOKEN_ENCRYPTION_KEY],
    ["SUPABASE_SECRET_KEY", process.env.SUPABASE_SECRET_KEY],
  ];
  return need.filter(([, v]) => !v).map(([k]) => k);
}

/** The server's own database client. It skips row rules: use it only after checking who is asking. */
export function adminDb(): SupabaseClient {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key || !SUPABASE_URL) throw new Error("SUPABASE_SECRET_KEY is not set");
  return createClient(SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export class GraphError extends Error {
  constructor(message: string, readonly code: number | null) {
    super(message);
  }
}

async function graph<T>(path: string, init?: { method?: string; params?: Record<string, string>; body?: unknown }) {
  const url = new URL(`${GRAPH}/${VERSION}/${path.replace(/^\//, "")}`);
  for (const [k, v] of Object.entries(init?.params ?? {})) url.searchParams.set(k, v);
  const res = await fetch(url, {
    method: init?.method ?? "GET",
    headers: init?.body ? { "content-type": "application/json" } : undefined,
    body: init?.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as T & { error?: { message?: string; code?: number } };
  if (!res.ok || json.error) {
    // Meta's message, without anything that could carry a token.
    const msg = String(json.error?.message ?? `Meta answered ${res.status}`).replace(/access_token=[^&\s]+/g, "access_token=…").slice(0, 300);
    throw new GraphError(msg, json.error?.code ?? null);
  }
  return json as T;
}

/** The Facebook window where a seller picks the Pages to connect. */
export function loginDialogUrl(redirectUri: string, state: string) {
  const u = new URL(`${DIALOG}/${VERSION}/dialog/oauth`);
  u.searchParams.set("client_id", process.env.META_APP_ID ?? "");
  u.searchParams.set("redirect_uri", redirectUri);
  u.searchParams.set("state", state);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", META_SCOPES.join(","));
  return u.toString();
}

/** Login code -> a long-lived user token (about 60 days; the Page tokens made from it do not expire). */
export async function exchangeCode(code: string, redirectUri: string) {
  const app = { client_id: process.env.META_APP_ID ?? "", client_secret: process.env.META_APP_SECRET ?? "" };
  const short = await graph<{ access_token: string }>("oauth/access_token", { params: { ...app, redirect_uri: redirectUri, code } });
  const long = await graph<{ access_token: string }>("oauth/access_token", {
    params: { ...app, grant_type: "fb_exchange_token", fb_exchange_token: short.access_token },
  });
  return long.access_token;
}

export type MetaPage = { id: string; name: string; access_token: string; instagram_business_account?: { id: string; username?: string } };

/** The Pages the seller allowed, with their tokens and linked Instagram accounts. */
export async function listPages(userToken: string) {
  const r = await graph<{ data: MetaPage[] }>("me/accounts", {
    params: { access_token: userToken, fields: "id,name,access_token,instagram_business_account{id,username}", limit: "50" },
  });
  return (r.data ?? []).filter((p) => p.id && p.access_token);
}

/** Asks Meta to send this Page's messages to Verity's webhook. */
export async function subscribePage(pageId: string, pageToken: string) {
  await graph(`${encodeURIComponent(pageId)}/subscribed_apps`, {
    method: "POST",
    params: { access_token: pageToken, subscribed_fields: "messages,messaging_postbacks,message_echoes" },
  });
}

/** Sends a text reply as the Page. Returns Meta's message ID. */
export async function sendText(pageToken: string, recipientId: string, text: string) {
  const r = await graph<{ message_id?: string }>("me/messages", {
    method: "POST",
    params: { access_token: pageToken },
    body: { recipient: { id: recipientId }, messaging_type: "RESPONSE", message: { text } },
  });
  return r.message_id ?? null;
}

/** The buyer's name, when Meta shares it. Never throws. */
export async function buyerName(platform: Platform, buyerId: string, pageToken: string) {
  try {
    const fields = platform === "instagram" ? "name,username" : "first_name,last_name";
    const r = await graph<{ first_name?: string; last_name?: string; name?: string; username?: string }>(encodeURIComponent(buyerId), {
      params: { access_token: pageToken, fields },
    });
    const name = platform === "instagram" ? r.name || (r.username ? `@${r.username}` : "") : [r.first_name, r.last_name].filter(Boolean).join(" ");
    return name.trim().slice(0, 200) || null;
  } catch {
    return null;
  }
}

/** The decrypted token of a connection, read with the server's own client. */
export async function connectionToken(db: SupabaseClient, connectionId: string) {
  const { data } = await db.from("channel_tokens").select("token_cipher").eq("connection_id", connectionId).maybeSingle();
  if (!data?.token_cipher) return null;
  return decryptToken(data.token_cipher, process.env.TOKEN_ENCRYPTION_KEY ?? "");
}
