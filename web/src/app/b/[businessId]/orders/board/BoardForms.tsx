"use client";

import { startTransition, useActionState, useRef, useState } from "react";
import { moveOrderAction } from "./actions";
import { savePackingPhotoAction } from "./photoActions";
import { FormMessage } from "@/components/FormMessage";
import { CONDITION_LABEL, COURIERS, RETURN_CONDITIONS, RTS_LABEL, RTS_STATUSES, type Lane } from "@/lib/orderFlow";
import { JT_PLACE_ORDER, type JtBooking } from "@/lib/jtBooking";
import { fitSize } from "@/lib/packingPhoto";

/** The buttons on one card of the Orders board, for the lane it is in. */
export function CardActions({ businessId, orderId, lane, courier, tracking }: {
  businessId: string; orderId: string; lane: Lane; courier: string | null; tracking: string | null;
}) {
  const askCancel = (e: React.MouseEvent) => {
    if (!window.confirm("Cancel this order? It leaves the board.")) e.preventDefault();
  };
  const [state, action, pending] = useActionState(moveOrderAction, undefined);
  const hidden = (
    <>
      <input type="hidden" name="business_id" value={businessId} />
      <input type="hidden" name="order_id" value={orderId} />
    </>
  );
  return (
    <div className="board-actions">
      {lane === "confirm" && (
        <form action={action} className="row">
          {hidden}
          <button className="btn small pri" name="step" value="confirm" disabled={pending}>Confirm</button>
          <button className="btn small" name="step" value="cancel" disabled={pending} onClick={askCancel}>Cancel order</button>
        </form>
      )}
      {lane === "ship" && (
        <form action={action} className="stack" style={{ gap: 6 }}>
          {hidden}
          <input name="courier" list="couriers" defaultValue={courier ?? ""} placeholder="Courier" aria-label="Courier" required />
          <input name="tracking" defaultValue={tracking ?? ""} placeholder="Tracking number (optional)" aria-label="Tracking number" />
          <div className="row">
            {/* First, so Enter in the tracking box saves it and does not ship. */}
            <button className="btn small" name="step" value="book" disabled={pending}>Save tracking</button>
            <button className="btn small pri" name="step" value="ship" disabled={pending}>Shipped</button>
            <button className="btn small" name="step" value="cancel" disabled={pending} formNoValidate onClick={askCancel}>Cancel order</button>
          </div>
        </form>
      )}
      {lane === "on_the_way" && (
        <form action={action} className="stack" style={{ gap: 6 }}>
          {hidden}
          <button className="btn small pri" name="step" value="deliver" disabled={pending}>Delivered</button>
          <div className="row" style={{ flexWrap: "nowrap" }}>
            <select name="reason" aria-label="Why it came back" defaultValue="">
              <option value="" disabled>Came back? Why…</option>
              {RTS_STATUSES.map((s) => <option key={s} value={s}>{RTS_LABEL[s]}</option>)}
            </select>
            <button className="btn small" name="step" value="rts" disabled={pending}>Returned</button>
          </div>
        </form>
      )}
      {lane === "returning" && (
        <form action={action} className="row" style={{ flexWrap: "nowrap" }}>
          {hidden}
          <select name="condition" aria-label="Condition of the item" defaultValue="">
            <option value="" disabled>Item condition…</option>
            {RETURN_CONDITIONS.map((c) => <option key={c} value={c}>{CONDITION_LABEL[c]}</option>)}
          </select>
          <button className="btn small pri" name="step" value="got_back" disabled={pending}>Save</button>
        </form>
      )}
      <FormMessage state={state} />
    </div>
  );
}

/**
 * "Book in J&T". With the Verity Chrome extension, the extension opens J&T and fills the form (see extension/).
 * Without it, the buyer's details are copied for J&T's own "Paste & Auto-fill" box.
 */
export function BookJt({ booking }: { booking: JtBooking }) {
  const [note, setNote] = useState("");
  const button = useRef<HTMLButtonElement>(null);
  const cod = booking.cod ? ` Set the COD amount to ₱${booking.cod} yourself.` : "";
  async function open() {
    // The extension answers on the button itself; no answer (missing, removed or updated) means copy instead.
    if (button.current?.dataset.taken) return;
    const copied = navigator.clipboard?.writeText(booking.text);
    window.open(JT_PLACE_ORDER, "_blank", "noopener");
    try {
      if (!copied) throw new Error("no clipboard");
      await copied;
      setNote(`Copied. On J&T, step 2 (Recipient): paste it in the box and press Paste & Auto-fill.${cod}`);
    } catch {
      setNote(`Could not copy. Type the buyer's details on J&T.${cod}`);
    }
  }
  return (
    <div>
      <button ref={button} type="button" className="btn small" data-jt-booking={JSON.stringify(booking)} onClick={open}>Book in J&amp;T</button>
      {note && <p className="small muted" role="status">{note}</p>}
    </div>
  );
}

/** Courier suggestions for every "Courier" box on the page. */
export function CourierList() {
  return (
    <datalist id="couriers">
      {COURIERS.map((c) => <option key={c} value={c} />)}
    </datalist>
  );
}

/** Shrinks a photo in the browser (about 100-200 KB) so uploads are quick on mobile data and storage stays small. */
async function shrinkPhoto(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode(); // the browser turns the photo upright from its camera data
    const { width, height } = fitSize(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d")!.drawImage(img, 0, 0, width, height);
    return await new Promise((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no photo"))), "image/jpeg", 0.7));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** "Packing photo" button: opens the camera on phones, shrinks the photo, saves it on the order. */
export function PackingPhoto({ businessId, orderId, hasPhoto }: { businessId: string; orderId: string; hasPhoto: boolean }) {
  const [state, action, saving] = useActionState(savePackingPhotoAction, undefined);
  const [shrinking, setShrinking] = useState(false);
  const [problem, setProblem] = useState("");
  const busy = saving || shrinking;

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // so the same photo can be picked again after a failure
    if (!file) return;
    setProblem("");
    setShrinking(true);
    try {
      const blob = await shrinkPhoto(file);
      const fd = new FormData();
      fd.set("business_id", businessId);
      fd.set("order_id", orderId);
      fd.set("photo", new File([blob], "packing.jpg", { type: "image/jpeg" }));
      startTransition(() => action(fd));
    } catch {
      setProblem("Could not read that photo. Try taking it again.");
    } finally {
      setShrinking(false);
    }
  }

  return (
    <div className="board-photo-pick">
      <label className={`btn small${busy ? " disabled" : ""}`} aria-disabled={busy}>
        {busy ? "Saving photo…" : hasPhoto ? "📷 Retake packing photo" : "📷 Packing photo"}
        <input type="file" accept="image/*" capture="environment" onChange={onPick} disabled={busy} />
      </label>
      {problem ? <p className="notice error" role="alert">{problem}</p> : <FormMessage state={state} />}
    </div>
  );
}
