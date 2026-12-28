import type { Metadata } from "next";
import Link from "next/link";
import { CAN_WRITE, MANAGES, requireMembership } from "@/lib/auth";
import { aiEnabled } from "@/lib/ai/readOrder";
import { agentMode } from "@/lib/ai/runner";
import { metaMissing } from "@/lib/meta/graph";
import { replyWindow } from "@/lib/meta/webhook";
import { missingFrom, orderTotal, readOrder } from "@/lib/ai/seller";
import { botProducts } from "@/lib/ai/sellerBot";
import { fromBot, orderMark } from "@/lib/botQueue";
import { readBotInfo } from "@/lib/shopBot";
import type { Sale } from "../bot/BotParts";
import { BotLine, BotOrder, DisconnectButton, InboxLive, ReplyBox, ThreadButtons } from "./InboxParts";

export const metadata: Metadata = { title: "Inbox" };

type Thread = {
  id: string; connection_id: string; customer_name: string | null; external_user_id: string; status: "open" | "done";
  unread: number; last_message_at: string; last_inbound_at: string | null; last_preview: string | null;
  bot_paused_at: string | null; bot_needs: string | null; bot_order: unknown; bot_order_done: boolean; bot_order_ref: string | null;
};
type Message = { id: string; direction: "in" | "out"; body: string; attachments: { type: string; url: string | null }[]; by_ai: boolean; sent_by: string | null; created_at: string };
type Connection = { id: string; platform: "facebook" | "instagram"; name: string; status: string; last_error: string | null; last_event_at: string | null };

const NOTICE: Record<string, string> = {
  role: "Only an owner or admin can connect a Page.",
  setup: "The inbox is not switched on for this site yet. See the setup steps below.",
  cancelled: "Connecting was cancelled. Nothing changed.",
  expired: "That took too long. Press Connect Facebook Page again.",
  nopages: "Facebook did not share any Page. Press Connect again and tick your Page in Facebook's window.",
  meta: "Facebook did not finish connecting. Please try again.",
};

const when = (iso: string) => {
  const d = new Date(iso);
  const sameDay = d.toLocaleDateString("en-CA", { timeZone: "Asia/Manila" }) === new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
  return d.toLocaleString("en-PH", sameDay ? { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" } : { timeZone: "Asia/Manila", month: "short", day: "numeric" });
};
const label = (p: string) => (p === "instagram" ? "Instagram" : "Messenger");

export default async function Inbox({ params, searchParams }: PageProps<"/b/[businessId]/inbox">) {
  const { businessId } = await params;
  const sp = await searchParams;
  const { supabase, role, business } = await requireMembership(businessId);
  const base = `/b/${business.id}`;
  const show = sp.show === "done" ? "done" : "open";
  const selected = typeof sp.t === "string" && /^[0-9a-f-]{36}$/.test(sp.t) ? sp.t : null;
  const manager = MANAGES.includes(role);

  const [conns, threads, counts, bot] = await Promise.all([
    supabase.from("channel_connections").select("id, platform, name, status, last_error, last_event_at").eq("business_id", business.id).order("created_at"),
    supabase.from("inbox_threads").select("id, connection_id, customer_name, external_user_id, status, unread, last_message_at, last_inbound_at, last_preview, bot_paused_at, bot_needs, bot_order, bot_order_done, bot_order_ref")
      .eq("business_id", business.id).eq("status", show).order("last_message_at", { ascending: false }).limit(80),
    supabase.from("inbox_threads").select("id", { count: "exact", head: true }).eq("business_id", business.id).eq("status", "open"),
    supabase.from("businesses").select("bot_auto, bot_info").eq("id", business.id).single(),
  ]);

  if (conns.error || !CAN_WRITE.includes(role)) {
    return (
      <div className="stack">
        <h1 style={{ margin: 0 }}>Inbox</h1>
        <p className="notice">Buyer chats are for the people who handle orders. Ask an owner or admin if you need access.</p>
      </div>
    );
  }
  const connections = (conns.data ?? []) as Connection[];
  const active = connections.filter((c) => c.status !== "disconnected");
  const list = (threads.data ?? []) as Thread[];
  const byConn = new Map(connections.map((c) => [c.id, c]));

  let current: Thread | null = null;
  let messages: Message[] = [];
  if (selected) {
    const [t, m] = await Promise.all([
      supabase.from("inbox_threads").select("id, connection_id, customer_name, external_user_id, status, unread, last_message_at, last_inbound_at, last_preview, bot_paused_at, bot_needs, bot_order, bot_order_done, bot_order_ref")
        .eq("id", selected).eq("business_id", business.id).maybeSingle(),
      supabase.from("inbox_messages").select("id, direction, body, attachments, by_ai, sent_by, created_at")
        .eq("thread_id", selected).order("created_at", { ascending: false }).limit(100),
    ]);
    current = (t.data as Thread | null) ?? null;
    messages = ((m.data ?? []) as Message[]).reverse();
  }
  let sale: Sale | null = null;
  if (current?.bot_order_done) {
    const order = readOrder(current.bot_order);
    const { data: list } = await supabase.from("products").select("name, selling_price_centavos, stock_tracked, stock_on_hand")
      .eq("business_id", business.id).eq("is_active", true).order("name").limit(1000);
    sale = { order, missing: missingFrom(order), total: orderTotal(order, botProducts(list ?? [])), stage: "done" };
  }
  const missing = metaMissing();
  const canReply = CAN_WRITE.includes(role);
  const aiReady = aiEnabled() && (await agentMode(supabase, business.id, "chat_responder")) !== "off";
  const win = current ? replyWindow(current.last_inbound_at) : null;
  const notice = typeof sp.error === "string" ? NOTICE[sp.error] : null;
  const connected = typeof sp.connected === "string" ? Number(sp.connected) : null;
  const name = (t: Thread) => t.customer_name || `Buyer ${t.external_user_id.slice(-4)}`;

  return (
    <div className="stack">
      <InboxLive businessId={business.id} threadId={current?.id ?? null} unread={current?.unread ?? 0} />
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div>
          <h1 style={{ margin: 0 }}>Inbox</h1>
          <p className="muted" style={{ margin: "4px 0 0" }}>
            Messenger and Instagram chats from buyers. The Chat Responder drafts a reply from your own prices; you check it and send.
          </p>
        </div>
        {manager && !missing.length && <a className="btn pri" href={`/api/meta/connect?business=${business.id}`}>Connect Facebook Page</a>}
      </div>

      {notice && <p className="notice error" role="alert">{notice}</p>}
      {connected !== null && (
        <p className="notice ok" role="status">
          {connected ? `Connected ${connected} account${connected === 1 ? "" : "s"}. New buyer messages will show here.` : "Nothing new was connected."}
          {Number(sp.taken) > 0 && ` ${sp.taken} already belong to another business in Verity.`}
          {Number(sp.failed) > 0 && ` ${sp.failed} could not be connected; try again.`}
        </p>
      )}

      {missing.length > 0 && manager && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Switch on the inbox</h2>
          <p className="muted">These server settings are missing in Vercel: <b>{missing.join(", ")}</b>. The steps are in docs/META_INBOX_PLAN.md.</p>
        </div>
      )}

      {active.length === 0 && !missing.length && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Bring your buyer chats here</h2>
          <p>Connect your Facebook Page and its Instagram account. Every new buyer message shows here, for your whole team, with a reply drafted by the AI.</p>
          {manager ? (
            <a className="btn pri" href={`/api/meta/connect?business=${business.id}`}>Connect Facebook Page</a>
          ) : (
            <p className="muted">Ask an owner or admin to connect the shop&apos;s Page.</p>
          )}
        </div>
      )}

      {connections.length > 0 && (
        <div className="row small">
          {connections.map((c) => (
            <span key={c.id} className={`pill ${c.status === "active" ? "good" : c.status === "error" ? "bad" : ""}`} title={c.last_error ?? undefined}>
              {label(c.platform)} · {c.name}{c.status === "disconnected" ? " (disconnected)" : c.status === "error" ? " (needs reconnect)" : ""}
              {manager && c.status !== "disconnected" && <DisconnectButton businessId={business.id} connectionId={c.id} name={c.name} />}
            </span>
          ))}
        </div>
      )}

      {(connections.length > 0 || list.length > 0) && (
        <div className="inbox">
          <aside className="inbox-list" aria-label="Chats">
            <div className="tabs" style={{ marginBottom: 0 }}>
              <Link className="tab" href={`${base}/inbox`} aria-current={show === "open" ? "page" : undefined}>Open{counts.count ? ` (${counts.count})` : ""}</Link>
              <Link className="tab" href={`${base}/inbox?show=done`} aria-current={show === "done" ? "page" : undefined}>Done</Link>
            </div>
            {list.length === 0 && <p className="muted small" style={{ padding: 12 }}>{show === "open" ? "No open chats. New buyer messages show up here." : "No finished chats yet."}</p>}
            {list.map((t) => (
              <Link key={t.id} href={`${base}/inbox?${show === "done" ? "show=done&" : ""}t=${t.id}`}
                className={`inbox-item${t.id === current?.id ? " on" : ""}${t.unread ? " unread" : ""}`}>
                <span className="inbox-name">{name(t)}{t.unread > 0 && <span className="pill brand small">{t.unread}</span>}</span>
                <span className="muted small">{label(byConn.get(t.connection_id)?.platform ?? "facebook")} · {when(t.last_message_at)}</span>
                <span className="inbox-preview">{t.last_preview || "…"}</span>
                {(t.bot_needs || (t.bot_order_done && orderMark(t.bot_order_ref).state !== "saved")) && (
                  <span className="row" style={{ gap: 6 }}>
                    {t.bot_needs && <span className="pill warn small">Needs a person</span>}
                    {t.bot_order_done && orderMark(t.bot_order_ref).state !== "saved" && <span className="pill good small">Order to save</span>}
                  </span>
                )}
              </Link>
            ))}
          </aside>

          <section className="inbox-thread" aria-label="Conversation">
            {!current ? (
              <p className="muted" style={{ padding: 20 }}>Pick a chat on the left.</p>
            ) : (
              <>
                <div className="inbox-head">
                  <div>
                    <b>{name(current)}</b>
                    <div className="muted small">{label(byConn.get(current.connection_id)?.platform ?? "facebook")} · {byConn.get(current.connection_id)?.name} · <span className={win?.open ? "" : "warn-text"}>{win?.label}</span></div>
                  </div>
                  {canReply && <ThreadButtons businessId={business.id} threadId={current.id} status={current.status} />}
                </div>
                {canReply && bot.data?.bot_auto && <BotLine key={`bot-${current.id}`} businessId={business.id} threadId={current.id} paused={Boolean(current.bot_paused_at)} needs={current.bot_needs} />}
                <div className="inbox-msgs" id="inbox-msgs">
                  {messages.map((m) => (
                    <div key={m.id} className={`bubble ${m.direction}`}>
                      {m.body && <div className="bubble-text">{m.body}</div>}
                      {m.attachments?.map((a, i) => a.url && a.type === "image"
                        ? (
                          <a key={i} href={a.url} target="_blank" rel="noreferrer noopener">
                            {/* eslint-disable-next-line @next/next/no-img-element -- a photo on Meta's servers, shown as is */}
                            <img src={a.url} alt="Photo from the buyer" className="bubble-img" />
                          </a>
                        )
                        : <div key={i} className="muted small">[{a.type}]</div>)}
                      <div className="bubble-meta">{when(m.created_at)}{fromBot(m) ? " · sent by the bot" : m.by_ai ? " · drafted by AI" : ""}</div>
                    </div>
                  ))}
                </div>
                {canReply && sale && <BotOrder key={`order-${current.id}`} businessId={business.id} threadId={current.id} sale={sale} shipping={readBotInfo(bot.data?.bot_info).shipping} savedRef={orderMark(current.bot_order_ref).ref} />}
                {canReply && (
                  <ReplyBox key={current.id} businessId={business.id} threadId={current.id} windowOpen={Boolean(win?.open)} aiReady={aiReady}
                    orderHref={`${base}/orders/new?thread=${current.id}`} />
                )}
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
