"use client";

import { useRef, useState } from "react";
import { EMPTY_SENDER, JT_CATEGORIES, JT_PLACE_ORDER, jtReady, readSender, type JtBooking, type JtSender } from "@/lib/jtBooking";

const SENDER_BOXES: { key: keyof JtSender; label: string; hint: string; autoComplete: string }[] = [
  { key: "name", label: "Your name or shop", hint: "Shop name", autoComplete: "name" },
  { key: "phone", label: "Your mobile number", hint: "09XXXXXXXXX", autoComplete: "tel-national" },
  { key: "street", label: "Street and barangay", hint: "123 Sample St, Brgy. Poblacion", autoComplete: "street-address" },
  { key: "city", label: "City", hint: "Makati City", autoComplete: "address-level2" },
  { key: "province", label: "Province", hint: "Metro Manila", autoComplete: "address-level1" },
];

type Ship = { sender: JtSender; category: string; grams: number; exact: boolean; ask: string };

/**
 * "Book in J&T": one press when the shop's shipping details are saved; "Change" opens the boxes for this one parcel.
 * The Verity Chrome extension then opens J&T and fills it up to the last step (see extension/). Without the extension,
 * the buyer's details are copied for J&T's own "Paste & Auto-fill" box.
 */
export function BookJt({ booking, ship }: { booking: JtBooking; ship: Ship | null }) {
  const [open, setOpen] = useState(false);
  const [sender, setSender] = useState(EMPTY_SENDER);
  const [editSender, setEditSender] = useState(false);
  const [parcel, setParcel] = useState({ weight: "", goodsValue: booking.worth, category: "PARCEL" });
  const [note, setNote] = useState("");
  const button = useRef<HTMLButtonElement>(null); // the one in the boxes
  const storeKey = `jt-sender:${booking.businessId}`;
  const ready = jtReady(booking, sender, parcel);
  const missing = typeof ready === "string" ? ready : "";

  // The answers Verity already has: enough to book with one press.
  const known = ship && { weight: ship.ask ? "" : String(ship.grams / 1000), goodsValue: booking.worth, category: ship.category };
  const oneClick = ship && known ? jtReady(booking, ship.sender, known) : null;

  function start() {
    if (ship && known) {
      setSender(ship.sender);
      setParcel(known);
      setEditSender(false);
      setNote(ship.ask ? `How heavy is this parcel? Add the weight of ${ship.ask} on the Products page and Verity will know next time.`
        : typeof oneClick === "string" ? oneClick : "");
      return setOpen(true);
    }
    let saved = EMPTY_SENDER;
    try {
      saved = readSender(localStorage.getItem(storeKey));
    } catch { /* storage is blocked: type it each time */ }
    setSender(saved);
    setEditSender(Object.values(saved).some((v) => !v));
    setNote("");
    setOpen(true);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (missing) {
      if (missing.includes("Your") || missing.includes("your")) setEditSender(true);
      return setNote(missing);
    }
    if (!ship) {
      try {
        localStorage.setItem(storeKey, JSON.stringify(sender));
      } catch { /* not remembered, still booked */ }
    }
    setEditSender(false);
    await hand(button.current);
  }

  async function hand(pressed: HTMLButtonElement | null) {
    // The extension marks the button when it takes the order; no mark (missing, removed or updated) means copy instead.
    if (pressed?.dataset.taken) return setNote("J&T is open in a new tab and fills itself. Check it there and submit.");
    const cod = booking.cod ? ` Set the COD amount to ₱${booking.cod} yourself.` : "";
    const copied = navigator.clipboard?.writeText(booking.text);
    window.open(JT_PLACE_ORDER, "_blank", "noopener");
    try {
      if (!copied) throw new Error("no clipboard");
      await copied;
      setNote(`The Verity extension is not on, so only the buyer was copied. On J&T, step 2: paste it and press Auto-fill.${cod}`);
    } catch {
      setNote(`The Verity extension is not on. Type the details on J&T.${cod}`);
    }
  }

  if (!open && known && typeof oneClick === "object") return (
    <div className="stack jt-form">
      <div className="row" style={{ gap: 6 }}>
        <button type="button" className="btn small pri" data-jt-booking={JSON.stringify(oneClick)} onClick={(e) => hand(e.currentTarget)}>Book in J&amp;T</button>
        <button type="button" className="btn small" onClick={start}>Change</button>
      </div>
      <div className="small muted">{known.weight} kg{ship?.exact ? "" : " (estimate)"} · worth ₱{known.goodsValue} · {known.category.toLowerCase()}</div>
      {note && <p className="small" role="status">{note}</p>}
    </div>
  );
  if (!open) return <div><button type="button" className="btn small" onClick={start}>Book in J&amp;T</button></div>;
  return (
    <form onSubmit={submit} noValidate className="stack jt-form" aria-label={`Book ${booking.ref || booking.name} in J&T`}>
      <label>Weight (kg)
        <input inputMode="decimal" value={parcel.weight} placeholder="0.5" onChange={(e) => setParcel({ ...parcel, weight: e.target.value })} />
      </label>
      <label>Value of the goods (₱)
        <input inputMode="decimal" value={parcel.goodsValue} onChange={(e) => setParcel({ ...parcel, goodsValue: e.target.value })} />
        <span className="muted">J&amp;T adds a small fee based on this.</span>
      </label>
      <label>Category
        <select value={parcel.category} onChange={(e) => setParcel({ ...parcel, category: e.target.value })}>
          {JT_CATEGORIES.map((c) => <option key={c} value={c}>{c[0] + c.slice(1).toLowerCase()}</option>)}
        </select>
      </label>
      {editSender ? SENDER_BOXES.map((b) => (
        <label key={b.key}>{b.label}
          <input value={sender[b.key]} placeholder={b.hint} autoComplete={b.autoComplete} onChange={(e) => setSender({ ...sender, [b.key]: e.target.value })} />
        </label>
      )) : (
        <div className="small">From: {sender.name}, {sender.city}{" "}
          <button type="button" className="btn small" onClick={() => setEditSender(true)}>Change</button>
        </div>
      )}
      {editSender && <p className="small muted">{ship ? "Changes here are for this parcel only. Change them for good in Settings." : "Your details are remembered on this device only."}</p>}
      <div className="row">
        <button ref={button} className="btn small pri" data-jt-booking={missing ? undefined : JSON.stringify(ready)}>Open J&amp;T, filled in</button>
        <button type="button" className="btn small" onClick={() => setOpen(false)}>Close</button>
      </div>
      {note && <p className="small" role="status">{note}</p>}
    </form>
  );
}
