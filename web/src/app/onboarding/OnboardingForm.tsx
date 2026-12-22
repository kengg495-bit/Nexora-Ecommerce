"use client";

import { useActionState, useState } from "react";
import { createBusiness, joinWaitlist } from "./actions";
import { FormMessage } from "@/components/FormMessage";
import { SubmitButton } from "@/components/SubmitButton";
import { BUSINESS_TYPES, CATEGORIES, CHANNELS, ORDER_BANDS, WAITLIST_NEEDS } from "@/lib/options";

export function OnboardingForm() {
  const [type, setType] = useState<string | null>(null);
  const picked = BUSINESS_TYPES.find((t) => t.value === type);
  return (
    <div className="stack">
      <div className="tiles" role="group" aria-label="Business type">
        {BUSINESS_TYPES.map((t) => (
          <button key={t.value} type="button" className="tile" aria-pressed={type === t.value} onClick={() => setType(t.value)}>
            <b>{t.label}</b>
            <span className="muted small">{t.help}</span>
            {!t.ready && (
              <>
                {" "}
                <span className="pill">Coming soon</span>
              </>
            )}
          </button>
        ))}
      </div>
      {picked?.ready && <ShopForm />}
      {picked && !picked.ready && <WaitlistForm type={picked.value} label={picked.label} />}
    </div>
  );
}

function ShopForm() {
  const [state, action] = useActionState(createBusiness, undefined);
  return (
    <form action={action} className="card stack">
      <h2>Your shop</h2>
      <div className="field">
        <label htmlFor="name">Shop name</label>
        <input id="name" name="name" type="text" maxLength={120} placeholder="e.g. Luna Beauty PH" required />
      </div>
      <div className="field">
        <label htmlFor="category">What do you sell?</label>
        <select id="category" name="category" defaultValue="">
          <option value="">Choose one</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>
      <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="muted small" style={{ marginBottom: 6 }}>Where do you sell? (pick all)</legend>
        <div className="checks">
          {CHANNELS.map((c) => (
            <label key={c.value} className="check">
              <input type="checkbox" name="channels" value={c.value} /> {c.label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="field">
        <label htmlFor="orders">How many orders a month?</label>
        <select id="orders" name="orders" defaultValue="">
          <option value="">Choose one</option>
          {ORDER_BANDS.map((b) => (
            <option key={b.value} value={b.value}>{b.label}</option>
          ))}
        </select>
      </div>
      <FormMessage state={state} />
      <SubmitButton pendingText="Creating your shop…">Start my 14-day free trial</SubmitButton>
    </form>
  );
}

function WaitlistForm({ type, label }: { type: string; label: string }) {
  const [state, action] = useActionState(joinWaitlist, undefined);
  if (state?.message) return <FormMessage state={state} />;
  return (
    <form action={action} className="card stack">
      <h2>{label} is coming soon</h2>
      <p className="muted">Verity is available for ecommerce businesses first. Join the list and we will tell you when it is ready for you.</p>
      <input type="hidden" name="business_type" value={type} />
      <div className="field">
        <label htmlFor="business_name">Business name (optional)</label>
        <input id="business_name" name="business_name" type="text" maxLength={120} />
      </div>
      <div className="field">
        <label htmlFor="city">City (optional)</label>
        <input id="city" name="city" type="text" maxLength={80} />
      </div>
      <div className="field">
        <label>What would help you most?</label>
        <div className="checks">
          {WAITLIST_NEEDS.map((n) => (
            <label key={n} className="check">
              <input type="checkbox" name="needs" value={n} /> {n}
            </label>
          ))}
        </div>
      </div>
      <FormMessage state={state} />
      <SubmitButton pendingText="Saving…">Join the waitlist</SubmitButton>
    </form>
  );
}
