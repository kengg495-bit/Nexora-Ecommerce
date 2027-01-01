"use client";

import { useActionState } from "react";
import { tagOrder } from "./actions";
import { FormMessage } from "@/components/FormMessage";

/** The campaign tag under an order number. Opens to change it. */
export function TagForm({ businessId, orderId, orderRef, campaign }: { businessId: string; orderId: string; orderRef: string; campaign: string | null }) {
  const [state, action, pending] = useActionState(tagOrder, undefined);
  return (
    <details className="small muted">
      <summary>{campaign ? `Campaign: ${campaign}` : "Add campaign"}</summary>
      <form action={action} className="stack" style={{ gap: 4 }}>
        <input type="hidden" name="business_id" value={businessId} />
        <input type="hidden" name="order_id" value={orderId} />
        <div className="row" style={{ flexWrap: "nowrap" }}>
          <input key={campaign ?? ""} name="campaign" type="text" list="order-campaigns" defaultValue={campaign ?? ""} maxLength={200}
            aria-label={`Campaign for ${orderRef}`} style={{ width: 160, padding: "6px 8px" }} />
          <button className="btn small" disabled={pending}>Save</button>
        </div>
        <FormMessage state={state} />
      </form>
    </details>
  );
}
