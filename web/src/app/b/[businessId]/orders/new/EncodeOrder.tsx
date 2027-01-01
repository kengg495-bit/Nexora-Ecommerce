"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { checkCodRiskAction, readOrderAction, saveEncodedOrder, type Duplicate } from "./actions";
import { CopyText } from "../../ai/AiForms";
import type { CodRisk } from "@/lib/ai/codRiskCheck";
import { RISK_LABEL } from "@/lib/codRisk";
import { CHANNELS, PAYMENTS, emptyDraft, emptyItem, matchProduct, type Draft, type DraftItem, type ProductOption } from "@/lib/encode";
import { centavosToInput, formatPeso, parseMoney } from "@/lib/money";
import type { ReadImage } from "@/lib/ai/readOrder";
import { freeReadOrder } from "@/lib/freeReader";

type Pic = ReadImage & { name: string; url: string };

/** Shrinks a picture to at most 1600px on the long side, as JPEG, so it fits the upload limit. */
async function shrink(file: File): Promise<Pic> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const url = canvas.toDataURL("image/jpeg", 0.85);
  return { name: file.name, url, media_type: "image/jpeg", data: url.split(",")[1] };
}

const money = (s: string) => {
  try {
    return parseMoney(s) ?? 0;
  } catch {
    return 0;
  }
};

export function EncodeOrder({ businessId, products, aiOn, campaigns, initialText = "" }: { businessId: string; products: ProductOption[]; aiOn: boolean; campaigns: string[]; initialText?: string }) {
  const [text, setText] = useState(initialText);
  const [pics, setPics] = useState<Pic[]>([]);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [paid, setPaid] = useState("");
  const [error, setError] = useState("");
  const [dupes, setDupes] = useState<Duplicate[]>([]);
  const [saved, setSaved] = useState("");
  const [tagLost, setTagLost] = useState(false);
  const [reading, startRead] = useTransition();
  const [freeReading, setFreeReading] = useState<number | null>(null);
  // Seconds since "Fill in with AI" was pressed, so the wait never looks frozen.
  const [waited, setWaited] = useState(0);
  useEffect(() => {
    if (!reading) return;
    const start = Date.now();
    const t = setInterval(() => setWaited(Math.floor((Date.now() - start) / 1000)), 500);
    return () => {
      clearInterval(t);
      setWaited(0);
    };
  }, [reading]);
  const [saving, startSave] = useTransition();
  const [risk, setRisk] = useState<CodRisk | null>(null);
  const [savedRisk, setSavedRisk] = useState<CodRisk | null>(null);
  const [checking, startCheck] = useTransition();

  /** COD Risk Check: looks up this buyer's past orders and scores the order. Never blocks saving. */
  const riskReq = useRef(0);
  const checkRisk = (d: Draft) => {
    const n = ++riskReq.current;
    startCheck(async () => {
      const r = await checkCodRiskAction(businessId, d);
      if (n === riskReq.current) setRisk(r); // ignore an older check that finished late
    });
  };

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setDraft((d) => ({ ...d, [k]: v }));
    setDupes([]);
    setRisk(null);
    riskReq.current++;
  };
  const setItem = (n: number, patch: Partial<DraftItem>) =>
    setDraft((d) => ({ ...d, items: d.items.map((it, i) => (i === n ? { ...it, ...patch } : it)) }));

  const pickProduct = (n: number, value: string) => {
    const p = products.find((x) => x.name === value) ?? null;
    const current = draft.items[n];
    setItem(n, {
      product: value,
      product_id: p?.id ?? "",
      price: p && !current.price ? centavosToInput(p.price) : current.price,
    });
  };

  async function addPics(files: FileList | null) {
    if (!files) return;
    setError("");
    const room = 3 - pics.length;
    const list = Array.from(files).filter((f) => f.type.startsWith("image/")).slice(0, room);
    try {
      const done = await Promise.all(list.map(shrink));
      setPics((p) => [...p, ...done]);
    } catch {
      setError("Could not open that picture. Try a PNG or JPG screenshot.");
    }
  }

  function read() {
    setError("");
    setSaved("");
    startRead(async () => {
      const r = await readOrderAction(businessId, text, pics.map(({ media_type, data }) => ({ media_type, data })));
      if (!r.ok) return setError(r.error);
      setDraft((d) => ({ ...r.draft, campaign: d.campaign })); // the readers never guess the campaign
      setWarnings(r.warnings);
      setPaid(r.paid);
      setDupes([]);
      checkRisk(r.draft);
    });
  }

  /** Free path: reads screenshots on this device (Tesseract) and the chat with simple rules. No AI, no key. */
  async function freeRead() {
    setError("");
    setSaved("");
    setFreeReading(0);
    try {
      const { readPictures } = await import("@/lib/ocr");
      const seen = await readPictures(pics.map((p) => p.url), setFreeReading);
      const r = freeReadOrder([text, seen].filter((t) => t.trim()).join("\n"), products);
      setDraft((d) => ({ ...r.draft, campaign: d.campaign }));
      setWarnings(r.warnings);
      setPaid(r.paid);
      setDupes([]);
      checkRisk(r.draft);
    } catch {
      setError("The free reader could not read that. Type the order in step 2.");
    } finally {
      setFreeReading(null);
    }
  }

  function save(confirm: boolean) {
    setError("");
    startSave(async () => {
      const r = await saveEncodedOrder(businessId, draft, confirm);
      if (!r.ok) {
        setError(r.error);
        setDupes(r.duplicates ?? []);
        return;
      }
      setSaved(r.ref);
      setTagLost(Boolean(r.tagLost));
      setSavedRisk(r.risk && r.risk.level !== "low" ? r.risk : null);
      setRisk(null);
      setDraft(emptyDraft());
      setText("");
      setPics([]);
      setWarnings([]);
      setPaid("");
      setDupes([]);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  const itemsTotal = draft.items.reduce((s, i) => s + money(i.price) * (Number(i.qty) || 0), 0);
  const total = Math.max(0, itemsTotal - money(draft.discount) + money(draft.shipping_fee));
  const unknown = draft.items.filter((i) => i.product.trim() && !i.product_id);

  return (
    <div className="stack">
      {saved && (
        <p className="notice ok" role="status">
          Saved order <b>{saved}</b>. <Link href={`/b/${businessId}/orders?q=${saved}`}>See it in Orders</Link> or encode the next one.
          {savedRisk && <> <b>{RISK_LABEL[savedRisk.level]}</b>: it is in the <Link href={`/b/${businessId}/ai`}>AI feed</Link> to confirm with the buyer before shipping.</>}
        </p>
      )}

      {saved && tagLost && (
        <p className="notice warn" role="status">The order is saved, but its campaign tag is not. Add the tag in <Link href={`/b/${businessId}/orders?q=${saved}`}>Orders</Link>.</p>
      )}

      <section className="section lilac">
        <div className="section-h"><h2>1. Paste the chat or add screenshots</h2></div>
        <div className="section-body stack">
          {!aiOn && (
            <p className="notice">
              The AI reader is off, so use the <b>free reader</b>: it reads the chat and screenshots right here on this device (nothing is sent anywhere). Check every field before saving.
            </p>
          )}
          <div>
            <label htmlFor="chat">Customer chat</label>
            <textarea id="chat" rows={6} value={text} onChange={(e) => setText(e.target.value)} maxLength={8000}
              placeholder={"Hi po! Order ko po 2 Glow Serum, COD.\nLia Cruz 0917 123 4567\n12 Mabini St, Brgy. San Roque, Quezon City"} />
          </div>
          <div className="row">
            <label className="btn small" style={{ margin: 0 }}>
              Add screenshot
              <input type="file" accept="image/*" multiple hidden disabled={pics.length >= 3}
                onChange={(e) => { addPics(e.target.files); e.target.value = ""; }} />
            </label>
            <span className="small muted">Chat, GCash, Maya or bank receipt. Up to 3.</span>
          </div>
          {pics.length > 0 && (
            <div className="row">
              {pics.map((p, i) => (
                <figure key={i} style={{ margin: 0, position: "relative" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt={p.name} style={{ height: 96, borderRadius: 8, border: "1px solid var(--line)" }} />
                  <button type="button" className="btn small" aria-label={`Remove ${p.name}`}
                    style={{ position: "absolute", top: 4, right: 4, padding: "0 6px" }}
                    onClick={() => setPics((x) => x.filter((_, n) => n !== i))}>×</button>
                </figure>
              ))}
            </div>
          )}
          <div className="row">
            {aiOn && (
              <button type="button" className="btn pri" onClick={read} disabled={reading || freeReading !== null || (!text.trim() && !pics.length)}>
                {reading ? `Reading… ${waited}s` : "Fill in with AI"}
              </button>
            )}
            <button type="button" className={aiOn ? "btn" : "btn pri"} onClick={freeRead}
              disabled={reading || freeReading !== null || (!text.trim() && !pics.length)}>
              {freeReading !== null ? `Reading on this device… ${Math.round(freeReading * 100)}%` : "Fill in (free reader)"}
            </button>
            {pics.length > 0 && freeReading === null && <span className="small muted">The free reader downloads its reading engine once (about 15 MB).</span>}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="section-h"><h2>2. Check and save</h2></div>
        <div className="section-body stack">
          {warnings.length > 0 && (
            <div className="notice warn" role="status">
              <b>Check these:</b>
              <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>{warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
            </div>
          )}
          <div className="grid">
            <div><label htmlFor="e-name">Buyer name</label><input id="e-name" value={draft.customer_name} onChange={(e) => set("customer_name", e.target.value)} maxLength={200} /></div>
            <div><label htmlFor="e-phone">Phone</label><input id="e-phone" inputMode="tel" value={draft.customer_phone} onChange={(e) => set("customer_phone", e.target.value)}
            onBlur={() => draft.customer_phone.trim() && checkRisk(draft)} maxLength={40} /></div>
            <div><label htmlFor="e-channel">Channel</label>
              <select id="e-channel" value={draft.channel} onChange={(e) => set("channel", e.target.value as Draft["channel"])}>
                {CHANNELS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </div>
          </div>
          <div><label htmlFor="e-address">Address (house, street, barangay)</label><input id="e-address" value={draft.address} onChange={(e) => set("address", e.target.value)} maxLength={500} /></div>
          <div className="grid">
            <div><label htmlFor="e-city">City</label><input id="e-city" value={draft.city} onChange={(e) => set("city", e.target.value)} maxLength={100} /></div>
            <div><label htmlFor="e-province">Province</label><input id="e-province" value={draft.province} onChange={(e) => set("province", e.target.value)} maxLength={100} /></div>
            <div><label htmlFor="e-payment">Payment</label>
              <select id="e-payment" value={draft.payment} onChange={(e) => set("payment", e.target.value as Draft["payment"])}>
                {PAYMENTS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
              </select>
            </div>
          </div>

          <datalist id="product-list">{products.map((p) => <option key={p.id} value={p.name} />)}</datalist>
          <div className="tablewrap">
            <table>
              <thead><tr><th>Item</th><th style={{ width: 90 }}>Qty</th><th style={{ width: 130 }}>Price each (₱)</th><th style={{ width: 40 }} /></tr></thead>
              <tbody>
                {draft.items.map((it, n) => (
                  <tr key={n}>
                    <td><input list="product-list" aria-label={`Item ${n + 1}`} value={it.product} onChange={(e) => pickProduct(n, e.target.value)} maxLength={200} /></td>
                    <td><input aria-label={`Quantity ${n + 1}`} inputMode="numeric" value={it.qty} onChange={(e) => setItem(n, { qty: e.target.value.replace(/\D/g, "") })} /></td>
                    <td><input aria-label={`Price ${n + 1}`} inputMode="decimal" value={it.price} onChange={(e) => setItem(n, { price: e.target.value })} /></td>
                    <td>{draft.items.length > 1 && (
                      <button type="button" className="btn small" aria-label={`Remove item ${n + 1}`}
                        onClick={() => setDraft((d) => ({ ...d, items: d.items.filter((_, i) => i !== n) }))}>×</button>
                    )}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div><button type="button" className="btn small" onClick={() => setDraft((d) => ({ ...d, items: [...d.items, emptyItem()] }))}>+ Add item</button></div>
          {draft.items.map((it, n) => {
            if (!it.product.trim() || it.product_id) return null;
            const guess = matchProduct(it.product, products);
            return guess ? (
              <p key={n} className="notice warn row" style={{ margin: "8px 0 0" }}>
                <span>Did you mean <b>{guess.name}</b> for “{it.product}”?</span>
                <button type="button" className="btn small" onClick={() => setItem(n, { product: guess.name, product_id: guess.id, price: it.price || centavosToInput(guess.price) })}>
                  Use {guess.name}
                </button>
              </p>
            ) : null;
          })}
          {unknown.length > 0 && <p className="small muted">New product: {unknown.map((u) => u.product).join(", ")}. It will be added to Products (the owner adds the cost).</p>}

          <div className="grid">
            <div><label htmlFor="e-ship">Shipping fee charged to the buyer (₱)</label><input id="e-ship" inputMode="decimal" value={draft.shipping_fee} onChange={(e) => set("shipping_fee", e.target.value)} /></div>
            <div><label htmlFor="e-disc">Discount (₱)</label><input id="e-disc" inputMode="decimal" value={draft.discount} onChange={(e) => set("discount", e.target.value)} /></div>
          </div>
          <div><label htmlFor="e-notes">Notes</label><input id="e-notes" value={draft.notes} onChange={(e) => set("notes", e.target.value)} maxLength={1000} placeholder="e.g. call before delivery" /></div>

          <div>
            <label htmlFor="e-campaign">Campaign, video or vlogger (optional)</label>
            <input id="e-campaign" list="campaign-list" value={draft.campaign} onChange={(e) => set("campaign", e.target.value)} maxLength={200} placeholder="Same name as in your ads" />
            <datalist id="campaign-list">{campaigns.map((c) => <option key={c} value={c} />)}</datalist>
          </div>

          {(draft.payment === "cod" || draft.payment === "cop") && draft.customer_phone.trim() && (
            risk ? (
              <div className={`notice ${risk.level === "high" ? "error" : risk.level === "medium" ? "warn" : "ok"}`} role="status">
                <div className="row between">
                  <b>COD Risk Check: {RISK_LABEL[risk.level]}</b>
                  <button type="button" className="btn small" onClick={() => checkRisk(draft)} disabled={checking}>{checking ? "Checking…" : "Check again"}</button>
                </div>
                <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>{risk.reasons.map((w, i) => <li key={i}>{w}</li>)}</ul>
                {risk.level !== "low" && (
                  <div className="stack" style={{ marginTop: 8, gap: 6 }}>
                    <span className="small">Confirm with the buyer before shipping. Message to send:</span>
                    <span className="small" style={{ fontStyle: "italic" }}>{risk.message}</span>
                    <div><CopyText text={risk.message} /></div>
                  </div>
                )}
              </div>
            ) : (
              <div>
                <button type="button" className="btn small" onClick={() => checkRisk(draft)} disabled={checking}>
                  {checking ? "Checking COD risk…" : "Check COD risk"}
                </button>
              </div>
            )
          )}

          <div className="row between">
            <div>
              <div className="small muted">{draft.payment === "prepaid" ? "Order total (already paid)" : "Amount to collect"}</div>
              <div style={{ fontSize: 22, fontWeight: 600 }}>{formatPeso(total)}</div>
              {paid && <div className="small muted">Receipt shows {formatPeso(money(paid))}</div>}
            </div>
            <div className="row">
              <button type="button" className="btn" onClick={() => { setDraft(emptyDraft()); setWarnings([]); setPaid(""); setDupes([]); setError(""); setRisk(null); }}>Clear</button>
              <button type="button" className="btn pri" onClick={() => save(false)} disabled={saving}>{saving ? "Saving…" : "Save order"}</button>
            </div>
          </div>

          {error && (
            <div className="notice error" role="alert">
              {error}
              {dupes.length > 0 && (
                <>
                  <ul style={{ margin: "6px 0" }}>
                    {dupes.map((d) => <li key={d.id}>{d.date} · {d.ref}{d.name ? ` · ${d.name}` : ""}</li>)}
                  </ul>
                  <button type="button" className="btn small" onClick={() => save(true)} disabled={saving}>Yes, save as a new order</button>
                </>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
