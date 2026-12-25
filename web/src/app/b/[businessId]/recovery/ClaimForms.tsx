"use client";

import { useActionState } from "react";
import { setClaimAction } from "./actions";
import { FormMessage } from "@/components/FormMessage";
import { centavosToInput } from "@/lib/money";
import type { ClaimStatus, RecoveryKind } from "@/lib/profit/recovery";

type Props = {
  businessId: string;
  orderId: string;
  kind: RecoveryKind;
  status: ClaimStatus | null;
  amountCentavos: number;
};

/** The next steps for one claim: file it, then record what the courier or platform said. */
export function ClaimButtons({ businessId, orderId, kind, status, amountCentavos }: Props) {
  const [state, action, pending] = useActionState(setClaimAction, undefined);
  const hidden = (
    <>
      <input type="hidden" name="business_id" value={businessId} />
      <input type="hidden" name="order_id" value={orderId} />
      <input type="hidden" name="kind" value={kind} />
    </>
  );
  return (
    <div className="stack" style={{ gap: 8 }}>
      {!status && (
        <form action={action} className="row" style={{ alignItems: "end" }}>
          {hidden}
          <label className="small" style={{ flex: "1 1 220px" }}>
            Ticket or reference (optional)
            <input name="note" maxLength={300} placeholder="e.g. J&T ticket 12345" />
          </label>
          <button className="btn small pri" name="status" value="filed" disabled={pending}>I filed it</button>
          <button className="btn small" name="status" value="dismissed" disabled={pending}>Not claiming</button>
        </form>
      )}
      {status === "filed" && (
        <form action={action} className="row" style={{ alignItems: "end" }}>
          {hidden}
          <label className="small" style={{ width: 150 }}>
            Amount received (₱)
            <input name="amount" inputMode="decimal" defaultValue={centavosToInput(amountCentavos)} />
          </label>
          <button className="btn small pri" name="status" value="won" disabled={pending}>Money received</button>
          <button className="btn small" name="status" value="lost" disabled={pending}>Not approved</button>
          <button className="btn small" name="status" value="todo" disabled={pending}>Undo</button>
        </form>
      )}
      {status && status !== "filed" && (
        <form action={action} className="row">
          {hidden}
          <button className="btn small" name="status" value="todo" disabled={pending}>Undo</button>
        </form>
      )}
      <FormMessage state={state} />
    </div>
  );
}
