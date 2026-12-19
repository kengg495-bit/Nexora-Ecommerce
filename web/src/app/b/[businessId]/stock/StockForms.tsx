"use client";

import { useActionState } from "react";
import { recordStockAction, setLowAtAction } from "./actions";
import { FormMessage } from "@/components/FormMessage";

type Props = { businessId: string; productId: string; name: string };

function Hidden({ businessId, productId, name }: Props) {
  return (
    <>
      <input type="hidden" name="business_id" value={businessId} />
      <input type="hidden" name="product_id" value={productId} />
      <input type="hidden" name="name" value={name} />
    </>
  );
}

/** Blind count: the person types what they counted, and only sees the expected number after saving. */
export function CountForm(p: Props) {
  const [state, action, pending] = useActionState(recordStockAction, undefined);
  return (
    <form action={action} className="stack" style={{ gap: 4 }}>
      <Hidden {...p} />
      <input type="hidden" name="kind" value="count" />
      <div className="row" style={{ flexWrap: "nowrap" }}>
        <input name="qty" inputMode="numeric" placeholder="How many?" aria-label={`Count of ${p.name}`} required style={{ width: 110 }} />
        <button className="btn small pri" disabled={pending}>Save count</button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}

/** Stock arrived, or went in or out for another reason, and the alert level. */
export function UpdateForms(p: Props & { lowAt: number; tracked: boolean }) {
  const [rs, receive, rp] = useActionState(recordStockAction, undefined);
  const [as, adjust, ap] = useActionState(recordStockAction, undefined);
  const [ls, setLow, lp] = useActionState(setLowAtAction, undefined);
  if (!p.tracked) return <p className="small muted">Count it first (Count tab).</p>;
  return (
    <details>
      <summary className="small">Update</summary>
      <div className="stack" style={{ gap: 8, marginTop: 8 }}>
        <form action={receive} className="row" style={{ flexWrap: "nowrap" }}>
          <Hidden {...p} />
          <input type="hidden" name="kind" value="received" />
          <input name="qty" inputMode="numeric" placeholder="How many arrived" aria-label={`Received ${p.name}`} required style={{ width: 140 }} />
          <button className="btn small" disabled={rp}>Received</button>
        </form>
        <FormMessage state={rs} />
        <form action={adjust} className="stack" style={{ gap: 4 }}>
          <Hidden {...p} />
          <input type="hidden" name="kind" value="adjust" />
          <div className="row" style={{ flexWrap: "nowrap" }}>
            <select name="direction" aria-label="In or out" defaultValue="out">
              <option value="out">Take out</option>
              <option value="in">Add</option>
            </select>
            <input name="qty" inputMode="numeric" placeholder="How many" aria-label={`Adjust ${p.name}`} required style={{ width: 90 }} />
          </div>
          <div className="row" style={{ flexWrap: "nowrap" }}>
            <input name="note" placeholder="Why? (damaged, freebie…)" aria-label="Reason" required maxLength={200} />
            <button className="btn small" disabled={ap}>Save</button>
          </div>
        </form>
        <FormMessage state={as} />
        <form action={setLow} className="row" style={{ flexWrap: "nowrap" }}>
          <Hidden {...p} />
          <label className="small" style={{ whiteSpace: "nowrap" }}>Low at</label>
          <input name="low_at" inputMode="numeric" defaultValue={p.lowAt} aria-label={`Low stock alert for ${p.name}`} style={{ width: 70 }} />
          <button className="btn small" disabled={lp}>Set</button>
        </form>
        <FormMessage state={ls} />
      </div>
    </details>
  );
}
