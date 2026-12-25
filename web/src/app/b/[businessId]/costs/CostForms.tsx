"use client";

import { useActionState } from "react";
import { addAdSpend, addExpense, deleteCost } from "./actions";
import { FormMessage } from "@/components/FormMessage";
import { SubmitButton } from "@/components/SubmitButton";
import { AD_PLATFORMS } from "@/lib/imports/imports";

const CATEGORIES = [
  ["packaging", "Packaging"], ["salaries", "Salaries"], ["rent", "Rent"], ["software", "Apps and software"],
  ["utilities", "Utilities"], ["transport", "Transport"], ["other", "Other"],
];

export function ExpenseForm({ businessId, today }: { businessId: string; today: string }) {
  const [state, action] = useActionState(addExpense, undefined);
  return (
    <form action={action} className="stack">
      <input type="hidden" name="business_id" value={businessId} />
      <div className="row" style={{ alignItems: "flex-end" }}>
        <div style={{ flex: "1 1 140px" }}><label htmlFor="e-date">Date</label><input id="e-date" name="date" type="date" defaultValue={today} required /></div>
        <div style={{ flex: "1 1 140px" }}>
          <label htmlFor="e-cat">Type</label>
          <select id="e-cat" name="category" defaultValue="other">{CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </div>
        <div style={{ flex: "2 1 180px" }}><label htmlFor="e-desc">What for</label><input id="e-desc" name="description" type="text" maxLength={200} /></div>
        <div style={{ flex: "1 1 110px" }}><label htmlFor="e-amt">Amount (₱)</label><input id="e-amt" name="amount" type="text" inputMode="decimal" required /></div>
      </div>
      <label className="check"><input type="checkbox" name="receipt" /> I have the receipt (counts as verified)</label>
      <FormMessage state={state} />
      <div><SubmitButton className="btn pri" pendingText="Saving…">Add expense</SubmitButton></div>
    </form>
  );
}

export function AdSpendForm({ businessId, today }: { businessId: string; today: string }) {
  const [state, action] = useActionState(addAdSpend, undefined);
  return (
    <form action={action} className="stack">
      <input type="hidden" name="business_id" value={businessId} />
      <div className="row" style={{ alignItems: "flex-end" }}>
        <div style={{ flex: "1 1 140px" }}><label htmlFor="a-date">Date</label><input id="a-date" name="date" type="date" defaultValue={today} required /></div>
        <div style={{ flex: "1 1 160px" }}>
          <label htmlFor="a-plat">Platform</label>
          <select id="a-plat" name="platform" defaultValue="meta">{AD_PLATFORMS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</select>
        </div>
        <div style={{ flex: "2 1 180px" }}><label htmlFor="a-camp">Campaign</label><input id="a-camp" name="campaign" type="text" maxLength={200} /></div>
        <div style={{ flex: "1 1 110px" }}><label htmlFor="a-amt">Amount (₱)</label><input id="a-amt" name="amount" type="text" inputMode="decimal" required /></div>
      </div>
      <FormMessage state={state} />
      <div><SubmitButton className="btn pri" pendingText="Saving…">Add ad spend</SubmitButton></div>
    </form>
  );
}

export function DeleteCostButton({ businessId, table, id }: { businessId: string; table: "expenses" | "ad_spend"; id: string }) {
  const [state, action] = useActionState(deleteCost, undefined);
  return (
    <form action={action}>
      <input type="hidden" name="business_id" value={businessId} />
      <input type="hidden" name="table" value={table} />
      <input type="hidden" name="id" value={id} />
      {state?.error && <span className="bad small">{state.error}</span>}
      <SubmitButton className="btn small danger" pendingText="…">Delete</SubmitButton>
    </form>
  );
}
