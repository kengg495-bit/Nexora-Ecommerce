"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { formatPeso } from "@/lib/money";
import { SaveOrder, type Sale } from "../bot/BotParts";
import { disconnectChannel, draftInboxReply, markThreadRead, saveThreadOrder, sendInboxReply, setBotPaused, setThreadStatus } from "./actions";

/** Keeps the inbox fresh: checks for new messages every few seconds, marks the open chat read, scrolls down. */
export function InboxLive({ businessId, threadId, unread }: { businessId: string; threadId: string | null; unread: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 8000);
    return () => clearInterval(id);
  }, [router]);
  useEffect(() => {
    if (threadId && unread > 0) void markThreadRead(businessId, threadId);
  }, [businessId, threadId, unread]);
  useEffect(() => {
    const box = document.getElementById("inbox-msgs");
    if (box) box.scrollTop = box.scrollHeight;
  }, [threadId]);
  return null;
}

export function ReplyBox({ businessId, threadId, windowOpen, aiReady, orderHref }: {
  businessId: string; threadId: string; windowOpen: boolean; aiReady: boolean; orderHref: string;
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [fromAi, setFromAi] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drafting, startDraft] = useTransition();
  const [sending, startSend] = useTransition();

  const draft = () =>
    startDraft(async () => {
      setError(null);
      const r = await draftInboxReply(businessId, threadId);
      if (r.ok && r.text) {
        setText(r.text);
        setFromAi(true);
      } else if (!r.ok) setError(r.error);
    });
  const send = () =>
    startSend(async () => {
      setError(null);
      const r = await sendInboxReply(businessId, threadId, text, fromAi);
      if (!r.ok) return setError(r.error);
      setText("");
      setFromAi(false);
      router.refresh();
    });

  return (
    <div className="inbox-reply">
      {error && <p className="notice error small" role="alert" style={{ margin: 0 }}>{error}</p>}
      {fromAi && <p className="muted small" style={{ margin: 0 }}>Drafted by the Chat Responder. Check it, change anything, then send.</p>}
      <label htmlFor="inbox-reply" className="sr-only">Reply to the buyer</label>
      <textarea id="inbox-reply" rows={3} value={text} maxLength={2000} disabled={!windowOpen}
        placeholder={windowOpen ? "Type a reply, or press Draft with AI" : "The 24-hour reply window is closed. Wait for the buyer to message again."}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && text.trim() && !sending) send();
        }} />
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div className="row">
          {aiReady && (
            <button type="button" className="btn small" onClick={draft} disabled={drafting || !windowOpen}>
              {drafting ? "Drafting…" : "Draft with AI"}
            </button>
          )}
          <Link className="btn small" href={orderHref}>Make an order</Link>
        </div>
        <button type="button" className="btn pri small" onClick={send} disabled={sending || !text.trim() || !windowOpen}>
          {sending ? "Sending…" : "Send"}
        </button>
      </div>
    </div>
  );
}

export function ThreadButtons({ businessId, threadId, status }: { businessId: string; threadId: string; status: "open" | "done" }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button type="button" className="btn small" disabled={pending}
      onClick={() => start(async () => {
        await setThreadStatus(businessId, threadId, status === "open" ? "done" : "open");
        router.refresh();
      })}>
      {status === "open" ? "Mark done" : "Open again"}
    </button>
  );
}

/** What the bot is doing in this chat, with Pause and Resume. */
export function BotLine({ businessId, threadId, paused, needs }: { businessId: string; threadId: string; paused: boolean; needs: string | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="row small" id="bot-line" style={{ padding: "8px 14px", justifyContent: "space-between", borderBottom: "1px solid var(--line)" }}>
      <span>
        {paused ? <><b>Bot paused.</b> A person answers this chat.</> : needs ? <><b>Needs a person.</b> {needs}</> : <><b>Bot is answering.</b> Reply yourself to take over.</>}
        {error && <span role="alert" className="warn-text"> {error}</span>}
      </span>
      <button type="button" className="btn small" disabled={pending} onClick={() => start(async () => {
        const r = await setBotPaused(businessId, threadId, !paused);
        setError(r.ok ? null : r.error);
        router.refresh();
      })}>{paused ? "Resume bot" : "Pause bot"}</button>
    </div>
  );
}

/** The order the bot took in this chat. A person checks it, then saves it. */
export function BotOrder({ businessId, threadId, sale, shipping, savedRef }: { businessId: string; threadId: string; sale: Sale; shipping: string; savedRef: string | null }) {
  const router = useRouter();
  const [saving, start] = useTransition();
  const o = sale.order;
  return (
    <div className="notice" id="bot-order" style={{ margin: 12 }}>
      <b>Order complete</b>
      <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
        {o.items.map((i) => <li key={i.product}>{i.qty} x {i.product}</li>)}
        <li>Total {formatPeso(sale.total)} before shipping</li>
        {[o.name, o.phone, o.address, o.payment].filter(Boolean).map((v) => <li key={v}>{v}</li>)}
      </ul>
      {savedRef
        ? <p className="small" role="status" style={{ margin: "8px 0 0" }}>Saved as <b>{savedRef}</b>. <Link href={`/b/${businessId}/orders?q=${encodeURIComponent(savedRef)}`}>See it in Orders</Link></p>
        : <SaveOrder key={JSON.stringify(o)} sale={sale} shipping={shipping} saving={saving} start={start} onSaved={() => router.refresh()}
            onSave={(checked, anyway) => saveThreadOrder(businessId, threadId, checked, sale.total, anyway)} />}
    </div>
  );
}

export function DisconnectButton({ businessId, connectionId, name }: { businessId: string; connectionId: string; name: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button type="button" className="linkish" disabled={pending} style={{ marginLeft: 8 }}
      onClick={() => {
        if (!confirm(`Disconnect ${name}? New messages stop coming in. Old chats stay here.`)) return;
        start(async () => {
          await disconnectChannel(businessId, connectionId);
          router.refresh();
        });
      }}>
      Disconnect
    </button>
  );
}
