"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { FormMessage, type FormState } from "@/components/FormMessage";
import { MAX_FAQS, type BotInfo } from "@/lib/shopBot";
import { askBot, saveBotInfo, type BotAnswer } from "./actions";

const BOXES = [
  ["payment", "How can buyers pay?", "COD nationwide at GCash po"],
  ["shipping", "How much is shipping?", "₱80 po Metro Manila, ₱120 provincial"],
  ["delivery", "How long is delivery?", "2 to 3 days po Metro Manila, 4 to 7 days provincial"],
  ["location", "Where is your shop?", "Online shop lang po kami, from Makati"],
] as const;

export function BotInfoForm({ businessId, saved }: { businessId: string; saved: BotInfo }) {
  const [info, setInfo] = useState(saved);
  const [state, setState] = useState<FormState>();
  const [saving, start] = useTransition();
  const change = (next: Partial<BotInfo>) => { setInfo({ ...info, ...next }); setState(undefined); };
  const faq = (i: number, next: Partial<BotInfo["faqs"][number]>) => change({ faqs: info.faqs.map((f, n) => (n === i ? { ...f, ...next } : f)) });

  return (
    <form className="card stack" onSubmit={(e) => {
      e.preventDefault();
      start(async () => {
        try { setState(await saveBotInfo(businessId, info)); } catch { setState({ error: "Could not save. Check your internet and try again." }); }
      });
    }}>
      <h2>Your shop&apos;s answers</h2>
      <p className="muted small">Write them the way you talk to buyers. The bot sends them word for word.</p>
      {BOXES.map(([key, label, hint]) => (
        <div key={key}>
          <label htmlFor={`bot-${key}`}>{label}</label>
          <textarea id={`bot-${key}`} rows={2} maxLength={300} value={info[key]} placeholder={hint} onChange={(e) => change({ [key]: e.target.value })} />
        </div>
      ))}
      <h3 style={{ marginBottom: 0 }}>Other common questions</h3>
      {info.faqs.map((f, i) => (
        <div key={i} className="stack" style={{ gap: 6, borderTop: "1px solid var(--line)", paddingTop: 10 }}>
          <label htmlFor={`bot-ask-${i}`}>Words buyers use, separated by commas</label>
          <input id={`bot-ask-${i}`} type="text" maxLength={200} required value={f.ask} placeholder="legit, authentic, original" onChange={(e) => faq(i, { ask: e.target.value })} />
          <label htmlFor={`bot-answer-${i}`}>Your answer</label>
          <textarea id={`bot-answer-${i}`} rows={2} maxLength={400} required value={f.answer} onChange={(e) => faq(i, { answer: e.target.value })} />
          <div><button type="button" className="linkish" onClick={() => change({ faqs: info.faqs.filter((_, n) => n !== i) })}>Remove this question</button></div>
        </div>
      ))}
      {info.faqs.length < MAX_FAQS && (
        <div><button type="button" className="btn small" onClick={() => change({ faqs: [...info.faqs, { ask: "", answer: "" }] })}>Add a question</button></div>
      )}
      <FormMessage state={state} />
      <div><button type="submit" className="btn pri" disabled={saving}>{saving ? "Saving…" : "Save answers"}</button></div>
    </form>
  );
}

type Line = { from: "buyer" | "shop"; text: string; by?: "rules" | "ai" | "person"; usedAi?: boolean; note?: string };
const BY = { rules: "From your shop, no AI cost", ai: "Written by the AI", person: "Passed to your team" };

export function BotTestChat({ businessId }: { businessId: string }) {
  const [lines, setLines] = useState<Line[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [asking, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [lines, asking]);

  const replies = lines.filter((l) => l.by);
  const usedAi = replies.filter((l) => l.usedAi).length;
  const send = () => {
    const message = text.trim();
    if (!message || asking) return;
    const before = lines;
    setError(null);
    setText("");
    setLines([...before, { from: "buyer", text: message }]);
    start(async () => {
      let r: BotAnswer;
      try {
        r = await askBot(businessId, message, before.map(({ from, text: t }) => ({ from, text: t })));
      } catch {
        r = { ok: false, error: "No answer. Check your internet and try again." };
      }
      if (r.ok) return setLines([...before, { from: "buyer", text: message }, { from: "shop", text: r.text, by: r.by, usedAi: r.usedAi, note: r.note }]);
      setError(r.error);
      setLines(before);
      setText(message);
    });
  };

  return (
    <section className="card stack" aria-label="Test chat">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h2>Test chat</h2>
        {lines.length > 0 && <button type="button" className="btn small" disabled={asking} onClick={() => { setLines([]); setError(null); }}>Start over</button>}
      </div>
      <p className="muted small">Write like a buyer. Nothing is saved or sent to anyone.</p>
      <div className="inbox-msgs" ref={box} role="log" style={{ minHeight: 240 }}>
        {lines.length === 0 && <p className="muted small">Try: &quot;Hi po, magkano?&quot; or &quot;May COD po ba?&quot;</p>}
        {lines.map((l, i) => (
          <div key={i} className={`bubble ${l.from === "buyer" ? "in" : "out"}`}>
            <div className="bubble-text">{l.text}</div>
            {l.by && <div className="bubble-meta">{BY[l.by]}{l.note ? `. ${l.note}` : ""}</div>}
          </div>
        ))}
        {asking && <p className="muted small">The bot is answering…</p>}
      </div>
      {error && <p className="notice error small" role="alert">{error}</p>}
      <form className="row" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <label htmlFor="bot-message" className="sr-only">Message as a buyer</label>
        <input id="bot-message" type="text" maxLength={500} value={text} autoComplete="off" placeholder="Type as a buyer" style={{ flex: "1 1 180px" }} onChange={(e) => setText(e.target.value)} />
        <button type="submit" className="btn pri" disabled={asking || !text.trim()}>Send</button>
      </form>
      {replies.length > 0 && <p className="muted small" id="bot-score">{replies.length - usedAi} of {replies.length} replies used no AI.</p>}
    </section>
  );
}
