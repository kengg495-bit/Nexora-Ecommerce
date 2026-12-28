"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type TransitionStartFunction } from "react";
import { FormMessage, type FormState } from "@/components/FormMessage";
import { MAX_FAQS, type BotInfo } from "@/lib/shopBot";
import { EMPTY_ORDER, type SellerOrder, type SellerStage } from "@/lib/ai/seller";
import { splitAddress } from "@/lib/freeReader";
import { formatPeso } from "@/lib/money";
import type { SaveResult } from "../orders/new/actions";
import { askBot, saveBotAuto, saveBotInfo, saveChatOrder, type BotAnswer } from "./actions";

const BOXES = [
  ["payment", "How can buyers pay?", "COD nationwide at GCash po"],
  ["shipping", "How much is shipping?", "₱80 po Metro Manila, ₱120 provincial"],
  ["delivery", "How long is delivery?", "2 to 3 days po Metro Manila, 4 to 7 days provincial"],
  ["location", "Where is your shop?", "Online shop lang po kami, from Makati"],
] as const;

/** The switch for real buyers. */
export function BotAutoForm({ businessId, on, budget, pages, replies, cost }: { businessId: string; on: boolean; budget: number; pages: number; replies: number; cost: number }) {
  const [auto, setAuto] = useState(on);
  const [pesos, setPesos] = useState(String(budget));
  const [state, setState] = useState<FormState>();
  const [saving, start] = useTransition();
  return (
    <form className="card stack" onSubmit={(e) => {
      e.preventDefault();
      start(async () => {
        try { setState(await saveBotAuto(businessId, auto, pesos)); } catch { setState({ error: "Could not save. Check your internet and try again." }); }
      });
    }}>
      <h2>Answer real buyers</h2>
      <label className="row" style={{ gap: 8 }}>
        <input id="bot-auto" type="checkbox" checked={auto} onChange={(e) => { setAuto(e.target.checked); setState(undefined); }} />
        The bot answers new messages on your connected Pages
      </label>
      {pages === 0 && <p className="muted small">No Page is connected yet. Connect one in the <Link href={`/b/${businessId}/inbox`}>Inbox</Link> first.</p>}
      <p className="muted small">
        When someone on your team replies in a chat, the bot goes quiet there until you press Resume bot or Mark done. Turn off Facebook&apos;s own instant replies first: they look like a person replying.
      </p>
      <div>
        <label htmlFor="bot-budget">Most the AI may cost in a month (₱)</label>
        <input id="bot-budget" type="text" inputMode="numeric" maxLength={6} value={pesos} onChange={(e) => { setPesos(e.target.value); setState(undefined); }} />
        <p className="muted small">This month: {replies} replies, about ₱{cost.toFixed(2)} at paid AI prices. After the limit, ready answers still go out and the rest waits for your team.</p>
      </div>
      <FormMessage state={state} />
      <div><button type="submit" className="btn pri" disabled={saving}>{saving ? "Saving…" : "Save"}</button></div>
    </form>
  );
}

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
      <p className="muted small">The AI talks to buyers using only what you write here and your product list.</p>
      <div>
        <label htmlFor="bot-style">How should the bot talk?</label>
        <select id="bot-style" value={info.style} onChange={(e) => change({ style: e.target.value === "saver" ? "saver" : "ai" })}>
          <option value="ai">AI seller: talks in every message</option>
          <option value="saver">Saver: ready answers first, AI only when needed</option>
        </select>
      </div>
      <div>
        <label htmlFor="bot-about">What should the AI know about your products?</label>
        <textarea id="bot-about" rows={5} maxLength={3000} value={info.about} onChange={(e) => change({ about: e.target.value })}
          placeholder="What each product is for, who it is for, how to use it, sizes, what is inside the box" />
        <p className="muted small">For health or slimming products, write only what the approved label says. The AI never adds a claim of its own, and health questions go to your team.</p>
      </div>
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

const NEED: Record<string, string> = { product: "product and quantity", name: "full name", phone: "mobile number", address: "complete address", payment: "how they will pay" };
export type Sale = { order: SellerOrder; missing: string[]; total: number; stage: SellerStage };
const NO_SALE: Sale = { order: EMPTY_ORDER, missing: Object.keys(NEED), total: 0, stage: "talking" };

type Saved = Extract<SaveResult, { ok: true }>;
/** A finished chat order goes to Orders only when a person presses Save. */
export function SaveOrder({ sale, shipping, onSave, onSaved, saving, start }: {
  sale: Sale; shipping: string; onSave: (checked: { fee: string; city: string; province: string }, anyway: boolean) => Promise<SaveResult>;
  onSaved: (r: Saved) => void; saving: boolean; start: TransitionStartFunction;
}) {
  const place = splitAddress(sale.order.address);
  const [form, setForm] = useState({ fee: "", city: place.city, province: place.province });
  const [failed, setFailed] = useState<Extract<SaveResult, { ok: false }> | null>(null);
  const save = (anyway: boolean) => start(async () => {
    try {
      const r = await onSave(form, anyway);
      if (r.ok) onSaved(r); else setFailed(r);
    } catch { setFailed({ ok: false, error: "No answer. Look in Orders first, then try again." }); }
  });
  const field = (key: keyof typeof form, label: string, hint: string) => (
    <div>
      <label htmlFor={`bot-${key}`}>{label}</label>
      <input id={`bot-${key}`} type="text" inputMode={key === "fee" ? "decimal" : "text"} maxLength={key === "fee" ? 8 : 100} required value={form[key]} placeholder={hint}
        onChange={(e) => { setForm({ ...form, [key]: e.target.value }); setFailed(null); }} />
    </div>
  );
  const total = sale.total + Math.round((Number(form.fee) || 0) * 100);
  return (
    <form className="stack" style={{ gap: 8, marginTop: 10 }} onSubmit={(e) => { e.preventDefault(); save(false); }}>
      {field("city", "City or town", "Pasig")}
      {field("province", "Province", "Metro Manila")}
      {field("fee", "Shipping fee for this buyer (₱)", "80")}
      <p className="muted small">{shipping ? `Your shop's answer: ${shipping}. ` : ""}{sale.order.payment === "COD" ? "The rider will collect" : "The buyer still has to pay"} {formatPeso(total)}.</p>
      {failed && <p className="notice error small" role="alert">{failed.error}{failed.duplicates?.length ? ` (${failed.duplicates.map((d) => d.ref).join(", ")})` : ""}</p>}
      <div className="row">
        {failed?.duplicates?.length
          ? <button type="button" className="btn pri" disabled={saving} onClick={() => save(true)}>{saving ? "Saving…" : "Save as a new order"}</button>
          : <button type="submit" className="btn pri" disabled={saving}>{saving ? "Saving…" : "Save to Orders"}</button>}
      </div>
      <p className="muted small">Check the city and province. This makes a real order in this shop.</p>
    </form>
  );
}

type Line = { from: "buyer" | "shop"; text: string; by?: "rules" | "ai" | "person"; usedAi?: boolean; cost?: number; note?: string };
const BY = { rules: "From your shop, no AI cost", ai: "AI seller", person: "Passed to your team" };

export function BotTestChat({ businessId, shipping }: { businessId: string; shipping: string }) {
  const [lines, setLines] = useState<Line[]>([]);
  const [sale, setSale] = useState<Sale>(NO_SALE);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [asking, start] = useTransition();
  const [saving, startSave] = useTransition(); // kept here: the chat must not move on while its order is being saved
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [lines, asking]);

  const replies = lines.filter((l) => l.by);
  const usedAi = replies.filter((l) => l.usedAi).length;
  const cost = replies.reduce((n, l) => n + (l.cost ?? 0), 0);
  const o = sale.order;
  const started = o.items.length > 0 || Boolean(o.name || o.phone || o.address);
  const send = () => {
    const message = text.trim();
    if (!message || asking || saving) return;
    const before = lines;
    setError(null);
    setText("");
    setLines([...before, { from: "buyer", text: message }]);
    start(async () => {
      let r: BotAnswer;
      try {
        r = await askBot(businessId, message, before.map(({ from, text: t }) => ({ from, text: t })), sale.order);
      } catch {
        r = { ok: false, error: "No answer. Check your internet and try again." };
      }
      if (r.ok) {
        setSale({ order: r.order, missing: r.missing, total: r.total, stage: r.stage });
        return setLines([...before, { from: "buyer", text: message }, { from: "shop", text: r.text, by: r.by, usedAi: r.usedAi, cost: r.cost, note: r.note }]);
      }
      setError(r.error);
      setLines(before);
      setText(message);
    });
  };

  return (
    <section className="card stack" aria-label="Test chat">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h2>Test chat</h2>
        {lines.length > 0 && <button type="button" className="btn small" disabled={asking || saving} onClick={() => { setLines([]); setSale(NO_SALE); setSaved(null); setError(null); }}>Start over</button>}
      </div>
      <p className="muted small">Write like a buyer. Nothing is sent to anyone.</p>
      <div className="inbox-msgs" ref={box} role="log" style={{ minHeight: 240 }}>
        {lines.length === 0 && <p className="muted small">Try: &quot;Hi po, magkano?&quot; or &quot;Order po ako ng 2, COD&quot;</p>}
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
        <button type="submit" className="btn pri" disabled={asking || saving || !text.trim()}>Send</button>
      </form>
      {started && (
        <div className="notice" id="bot-order">
          <b>{sale.stage === "done" ? "Order complete" : "Order so far"}</b>
          <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
            {o.items.map((i) => <li key={i.product}>{i.qty} x {i.product}</li>)}
            {o.items.length > 0 && <li>Total {formatPeso(sale.total)} before shipping</li>}
            {[o.name, o.phone, o.address, o.payment].filter(Boolean).map((v) => <li key={v}>{v}</li>)}
          </ul>
          {sale.missing.length > 0 && <p className="small" style={{ margin: "6px 0 0" }}>Still needed: {sale.missing.map((m) => NEED[m]).join(", ")}</p>}
          {sale.stage === "done" && !saved && lines.some((l) => l.by === "person") && <p className="small" style={{ margin: "6px 0 0" }}><b>Part of this chat went to your team. Read it before you save.</b></p>}
          {sale.stage === "done" && !saved && <SaveOrder key={JSON.stringify(o)} sale={sale} shipping={shipping} onSave={(checked, anyway) => saveChatOrder(businessId, o, checked, sale.total, anyway)} onSaved={setSaved} saving={saving} start={startSave} />}
          {/* One order per chat: later changes are made in Orders. */}
          {saved && (
            <p className="notice ok small" role="status" style={{ marginTop: 10 }}>
              Saved as <b>{saved.ref}</b>. <Link href={`/b/${businessId}/orders?q=${saved.ref}`}>See it in Orders</Link> or <Link href={`/b/${businessId}/orders/board`}>book it in J&amp;T</Link>.
              {saved.risk && saved.risk.level !== "low" && <> Confirm it with the buyer first: it is in the <Link href={`/b/${businessId}/ai`}>AI feed</Link>.</>}
              {" "}Changes after this are not added to the saved order.
            </p>
          )}
        </div>
      )}
      {replies.length > 0 && (
        <p className="muted small" id="bot-score">
          {replies.length - usedAi} of {replies.length} replies used no AI. This chat costs about ₱{cost.toFixed(2)} at paid AI prices.
        </p>
      )}
    </section>
  );
}
