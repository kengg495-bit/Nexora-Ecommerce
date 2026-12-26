"use client";

import { useActionState } from "react";
import { saveProduct } from "./actions";
import { SubmitButton } from "@/components/SubmitButton";
import { centavosToInput } from "@/lib/money";

export function ProductCostForm({ businessId, productId, price, cost, weight, sizeInName }: {
  businessId: string; productId: string; price: number; cost: number;
  /** Grams; null when not set yet, undefined when weights could not be read (then the box is not shown). */
  weight?: number | null; sizeInName: number | "unclear" | null;
}) {
  const [state, action] = useActionState(saveProduct, undefined);
  return (
    <form action={action} className="row" style={{ justifyContent: "flex-end", flexWrap: "nowrap" }}>
      <input type="hidden" name="business_id" value={businessId} />
      <input type="hidden" name="product_id" value={productId} />
      <input name="price" type="text" inputMode="decimal" defaultValue={centavosToInput(price)} aria-label="Selling price" style={{ width: 100, padding: "6px 8px" }} />
      <input name="cost" type="text" inputMode="decimal" defaultValue={centavosToInput(cost)} aria-label="Cost per piece"
        placeholder="cost" style={{ width: 100, padding: "6px 8px", borderColor: cost ? undefined : "var(--cod)" }} />
      {weight !== undefined && (
        <input name="weight" type="text" inputMode="numeric" defaultValue={weight ?? ""} aria-label="Weight per piece in grams"
          placeholder={typeof sizeInName === "number" ? `${sizeInName}+` : "grams"} style={{ width: 80, padding: "6px 8px" }} />
      )}
      <SubmitButton className="btn small" pendingText="…">Save</SubmitButton>
      {state?.error && <span className="bad small">{state.error}</span>}
      {state?.message && <span className="good small">✓</span>}
    </form>
  );
}

export function AddProductForm({ businessId }: { businessId: string }) {
  const [state, action] = useActionState(saveProduct, undefined);
  return (
    <form action={action} className="card stack">
      <h2>Add a product</h2>
      <input type="hidden" name="business_id" value={businessId} />
      <div className="row" style={{ alignItems: "flex-end" }}>
        <div style={{ flex: "2 1 200px" }}><label htmlFor="p-name">Name</label><input id="p-name" name="name" type="text" required maxLength={200} /></div>
        <div style={{ flex: "1 1 100px" }}><label htmlFor="p-sku">SKU</label><input id="p-sku" name="sku" type="text" maxLength={80} /></div>
        <div style={{ flex: "1 1 100px" }}><label htmlFor="p-price">Price (₱)</label><input id="p-price" name="price" type="text" inputMode="decimal" /></div>
        <div style={{ flex: "1 1 100px" }}><label htmlFor="p-cost">Cost (₱)</label><input id="p-cost" name="cost" type="text" inputMode="decimal" /></div>
        <div><SubmitButton className="btn pri" pendingText="Saving…">Add</SubmitButton></div>
      </div>
      {state?.error && <p className="notice error">{state.error}</p>}
      {state?.message && <p className="notice ok">Added.</p>}
    </form>
  );
}
