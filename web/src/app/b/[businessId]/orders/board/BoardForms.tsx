"use client";

import { useActionState } from "react";
import { moveOrderAction } from "./actions";
import { FormMessage } from "@/components/FormMessage";
import { CONDITION_LABEL, COURIERS, RETURN_CONDITIONS, RTS_LABEL, RTS_STATUSES, type Lane } from "@/lib/orderFlow";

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

/** Courier suggestions for every "Courier" box on the page. */
export function CourierList() {
  return (
    <datalist id="couriers">
      {COURIERS.map((c) => <option key={c} value={c} />)}
    </datalist>
  );
}
