"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { disconnectChannel, draftInboxReply, markThreadRead, sendInboxReply, setThreadStatus } from "./actions";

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
