"use client";

import { useActionState } from "react";
import { saveRestockDays } from "./actions";
import { FormMessage } from "@/components/FormMessage";

export function RestockForm({ businessId, productId, name, supplierDays, keepDays }: {
  businessId: string; productId: string; name: string; supplierDays: number | null; keepDays: number;
}) {
  const [state, action, pending] = useActionState(saveRestockDays, undefined);
  return (
    <form action={action} className="stack" style={{ gap: 4 }}>
      <input type="hidden" name="business_id" value={businessId} />
      <input type="hidden" name="product_id" value={productId} />
      <div className="row" style={{ flexWrap: "nowrap" }}>
        <input name="supplier_days" type="text" inputMode="numeric" defaultValue={supplierDays ?? ""} placeholder="e.g. 14" required
          aria-label={`Supplier days for ${name}`} style={{ width: 80, padding: "6px 8px" }} />
        <input name="keep_days" type="text" inputMode="numeric" defaultValue={keepDays} required
          aria-label={`Days to keep for ${name}`} style={{ width: 80, padding: "6px 8px" }} />
        <button className="btn small" disabled={pending}>Save</button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
