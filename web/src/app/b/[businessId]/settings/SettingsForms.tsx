"use client";

import { useActionState } from "react";
import { deleteBusiness, saveEstimateRules, saveSettings } from "./actions";
import { FormMessage } from "@/components/FormMessage";
import { SubmitButton } from "@/components/SubmitButton";
import { CATEGORIES, CHANNELS, ORDER_BANDS } from "@/lib/options";

type B = { id: string; name: string; category: string | null; channels: string[]; monthly_orders_band: string | null };

export function SettingsForm({ business }: { business: B }) {
  const [state, action] = useActionState(saveSettings, undefined);
  return (
    <form action={action} className="card stack">
      <h2>Shop details</h2>
      <input type="hidden" name="business_id" value={business.id} />
      <div className="field">
        <label htmlFor="name">Shop name</label>
        <input id="name" name="name" type="text" maxLength={120} defaultValue={business.name} required />
      </div>
      <div className="field">
        <label htmlFor="category">What do you sell?</label>
        <select id="category" name="category" defaultValue={business.category ?? ""}>
          <option value="">Not set</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      <div className="field">
        <label>Where do you sell?</label>
        <div className="checks">
          {CHANNELS.map((c) => (
            <label key={c.value} className="check">
              <input type="checkbox" name="channels" value={c.value} defaultChecked={business.channels.includes(c.value)} /> {c.label}
            </label>
          ))}
        </div>
      </div>
      <div className="field">
        <label htmlFor="orders">Orders a month</label>
        <select id="orders" name="orders" defaultValue={business.monthly_orders_band ?? ""}>
          <option value="">Not set</option>
          {ORDER_BANDS.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
        </select>
      </div>
      <FormMessage state={state} />
      <div><SubmitButton className="btn pri" pendingText="Saving…">Save</SubmitButton></div>
    </form>
  );
}

export function DeleteBusinessForm({ businessId, name }: { businessId: string; name: string }) {
  const [state, action] = useActionState(deleteBusiness, undefined);
  return (
    <form action={action} className="card stack" style={{ borderColor: "rgba(255,107,129,.35)" }}>
      <h2 className="bad">Delete this business</h2>
      <p className="muted small">This removes the business, its team and all its data for good. It cannot be undone.</p>
      <input type="hidden" name="business_id" value={businessId} />
      <div className="field">
        <label htmlFor="confirm">Type <b>{name}</b> to confirm</label>
        <input id="confirm" name="confirm" type="text" autoComplete="off" required />
      </div>
      <FormMessage state={state} />
      <div><SubmitButton className="btn danger" pendingText="Deleting…">Delete business</SubmitButton></div>
    </form>
  );
}

export function EstimateRulesForm({ businessId, fee, delivery, rts }: { businessId: string; fee: number; delivery: number; rts: number }) {
  const [state, action] = useActionState(saveEstimateRules, undefined);
  const pct = (bps: number) => String(bps / 100);
  return (
    <form action={action} className="card stack">
      <h2>Estimate rules</h2>
      <p className="muted small">
        Used only until a courier or payout report gives the real number. Then the order becomes verified.
      </p>
      <input type="hidden" name="business_id" value={businessId} />
      <div className="row" style={{ alignItems: "flex-end" }}>
        <div style={{ flex: "1 1 180px" }}>
          <label htmlFor="collection_fee">Courier COD/COP fee (% of amount collected)</label>
          <input id="collection_fee" name="collection_fee" type="text" inputMode="decimal" defaultValue={pct(fee)} />
        </div>
        <div style={{ flex: "1 1 180px" }}>
          <label htmlFor="delivery_rate">Orders that get delivered (%)</label>
          <input id="delivery_rate" name="delivery_rate" type="text" inputMode="decimal" defaultValue={pct(delivery)} />
        </div>
        <div style={{ flex: "1 1 180px" }}>
          <label htmlFor="rts_fee">Return shipping (% of forward shipping)</label>
          <input id="rts_fee" name="rts_fee" type="text" inputMode="decimal" defaultValue={pct(rts)} />
        </div>
      </div>
      <FormMessage state={state} />
      <div><SubmitButton className="btn pri" pendingText="Saving…">Save rules</SubmitButton></div>
    </form>
  );
}
