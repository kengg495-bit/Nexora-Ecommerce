"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { decideChatJob, sendChatMessage } from "./ai/chatActions";
import { NavIcon } from "@/components/NavIcon";
import { CHAT_NAME, MENTIONS, type ChatAgent } from "@/lib/ai/teamChat";

export type ChatMessage = {
  id: string; author: string; user_id: string | null; audience: "team" | "money"; body: string;
  link_label: string | null; link_path: string | null; created_at: string;
  action?: string | null; action_status?: "pending" | "done" | "dismissed" | null; action_result?: string | null; decided_by?: string | null;
};

const APPROVE_LABEL: Record<string, string> = {
  save_order: "Approve: save the order",
  mark_confirmed: "Approve: buyer said YES",
  file_claim: "Approve: I sent the claim",
};

/** Approve / Dismiss under a helper's job. The job runs on the server as the person who presses it. */
function JobCard({ businessId, m, canDecide, names, me }: {
  businessId: string; m: ChatMessage; canDecide: boolean; names: Record<string, string>; me: string;
}) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [note, setNote] = useState("");
  const decide = (d: "approve" | "dismiss" | "force") =>
    start(async () => {
      const r = await decideChatJob(businessId, m.id, d);
      setNote(r.ok ? "" : r.error.replace(/^DUPLICATE: /, ""));
      router.refresh();
    });
  const who = m.decided_by ? (m.decided_by === me ? "you" : names[m.decided_by] ?? "a teammate") : null;
  if (m.action_status === "done") {
    return <p className="job-done small">✓ {m.action_result ?? "Done"}{who ? ` · approved by ${who}` : ""}</p>;
  }
  if (m.action_status === "dismissed") return <p className="small muted" style={{ margin: "6px 0 0" }}>Dismissed{who ? ` by ${who}` : ""}.</p>;
  const duplicate = m.action_result?.startsWith("DUPLICATE: ");
  return (
    <div className="job">
      {m.action_result && <p className="small warn-text" role="status" style={{ margin: 0 }}>{m.action_result.replace(/^DUPLICATE: /, "")}</p>}
      {note && note !== m.action_result?.replace(/^DUPLICATE: /, "") && <p className="bad small" role="alert" style={{ margin: 0 }}>{note}</p>}
      {canDecide ? (
        <div className="row" style={{ gap: 6 }}>
          {duplicate ? (
            <button type="button" className="btn pri small" disabled={busy} onClick={() => decide("force")}>Save anyway</button>
          ) : (
            <button type="button" className="btn pri small" disabled={busy} onClick={() => decide("approve")}>
              {busy ? "Working…" : APPROVE_LABEL[m.action ?? ""] ?? "Approve"}
            </button>
          )}
          <button type="button" className="btn small" disabled={busy} onClick={() => decide("dismiss")}>Dismiss</button>
        </div>
      ) : (
        <p className="small muted" style={{ margin: 0 }}>Waiting for someone who can approve this.</p>
      )}
    </div>
  );
}
export type ChatHelper = { key: string; color: string; icon: string };

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" });

/** The Verity AI team chat: one group chat for the business, where the AI helpers take questions and jobs. */
export function TeamChat({ businessId, base, me, names, helpers, messages, canPost }: {
  businessId: string; base: string; me: string; names: Record<string, string>; helpers: ChatHelper[];
  messages: ChatMessage[]; canPost: boolean;
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [sending, start] = useTransition();
  const [pendingText, setPendingText] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [messages.length, pendingText]);

  const send = () => {
    const t = text.trim();
    if (!t || sending) return;
    setError("");
    setPendingText(t);
    setText("");
    start(async () => {
      const r = await sendChatMessage(businessId, t);
      if (!r.ok) {
        setError(r.error);
        setText(t);
      }
      setPendingText("");
      router.refresh();
    });
  };

  const mention = (tag: string) => {
    setText((v) => (v.startsWith("@") ? v.replace(/^@\S+\s*/, `${tag} `) : `${tag} ${v}`));
    box.current?.focus();
  };

  const helperOf = (key: string) => helpers.find((h) => h.key === key);

  return (
    <section className="chat" aria-label="Team chat">
      <div className="row between" style={{ gap: 6 }}>
        <h2 className="rail-title">Team chat</h2>
        <span className="small muted">You and your AI helpers</span>
      </div>
      <div className="chat-list" ref={list} role="log" aria-live="polite">
        {!messages.length && !pendingText && (
          <p className="small muted" style={{ margin: 0 }}>
            Give your helpers a job or ask a question, like &quot;Anong ganap today?&quot;, &quot;@Recovery singilin ang J&amp;T&quot; or paste a buyer&apos;s chat to encode it.
          </p>
        )}
        {messages.map((m) => {
          if (m.author === "user") {
            const mine = m.user_id === me;
            return (
              <div key={m.id} className={`chat-msg person${mine ? " mine" : ""}`}>
                <div className="chat-who small">{mine ? "You" : names[m.user_id ?? ""] ?? "Teammate"} · {time(m.created_at)}</div>
                <div className="chat-bubble">{m.body}</div>
              </div>
            );
          }
          const h = helperOf(m.author);
          return (
            <div key={m.id} className="chat-msg helper">
              <span className="aiicon small" style={{ background: h?.color ?? "var(--brand)" }} aria-hidden="true">
                <NavIcon name={h?.icon ?? "ai"} />
              </span>
              <div style={{ minWidth: 0 }}>
                <div className="chat-who small"><b>{CHAT_NAME[m.author as ChatAgent] ?? m.author}</b> · {time(m.created_at)}</div>
                <div className="chat-bubble">{m.body}</div>
                {m.action && m.action_status && (
                  <JobCard businessId={businessId} m={m} canDecide={canPost} names={names} me={me} />
                )}
                {m.link_path && m.link_label && m.action_status !== "done" && (
                  <Link className="btn small" style={{ marginTop: 6 }} href={`${base}${m.link_path}`}>{m.link_label}</Link>
                )}
              </div>
            </div>
          );
        })}
        {pendingText && (
          <>
            <div className="chat-msg person mine">
              <div className="chat-who small">You</div>
              <div className="chat-bubble">{pendingText}</div>
            </div>
            <p className="small muted chat-typing">Your helpers are on it…</p>
          </>
        )}
      </div>
      {canPost ? (
        <form className="chat-form" onSubmit={(e) => { e.preventDefault(); send(); }}>
          <div className="chat-tags" aria-label="Ask a helper">
            {MENTIONS.map((m) => (
              <button key={m.tag} type="button" className="chip" onClick={() => mention(m.tag)}>{m.tag}</button>
            ))}
          </div>
          <label htmlFor="team-chat" className="sr-only">Message your AI helpers</label>
          <textarea id="team-chat" ref={box} rows={2} maxLength={2000} value={text} placeholder="Ask or give a job…"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
          {error && <p className="bad small" role="alert" style={{ margin: 0 }}>{error}</p>}
          <button type="submit" className="btn pri small" disabled={sending || !text.trim()}>{sending ? "Sending…" : "Send"}</button>
        </form>
      ) : (
        <p className="small muted" style={{ margin: 0 }}>Your role can read the team chat but not post in it.</p>
      )}
    </section>
  );
}
