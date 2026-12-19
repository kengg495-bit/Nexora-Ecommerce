"use client";

import { useActionState, useState } from "react";
import { decideAction, saveAgentMode, saveHandoff, setCostFromAction } from "./actions";
import { FormMessage } from "@/components/FormMessage";
import { SubmitButton } from "@/components/SubmitButton";
import { HANDOFF_TOPICS, MODE_LABEL, type AgentMode } from "@/lib/ai/agents";

/** Copies a drafted message so staff can paste it in Messenger, SMS or Viber. */
export function CopyText({ text, label = "Copy message" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="btn small" onClick={async () => {
      try {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 2000);
      } catch {
        setDone(false);
      }
    }}>{done ? "Copied ✓" : label}</button>
  );
}

export function DecideButtons({ businessId, actionId, status, approveLabel = "Approve" }: { businessId: string; actionId: string; status: string; approveLabel?: string }) {
  const [state, action] = useActionState(decideAction, undefined);
  return (
    <form action={action} className="row">
      <input type="hidden" name="business_id" value={businessId} />
      <input type="hidden" name="action_id" value={actionId} />
      {status === "needs_ok" && (
        <>
          <SubmitButton className="btn small pri" name="decision" value="approved" pendingText="…">{approveLabel}</SubmitButton>
          <SubmitButton className="btn small" name="decision" value="rejected" pendingText="…">Dismiss</SubmitButton>
        </>
      )}
      {status === "dismiss_only" && <SubmitButton className="btn small" name="decision" value="rejected" pendingText="…">Not now</SubmitButton>}
      {status === "done" && <SubmitButton className="btn small" name="decision" value="undone" pendingText="…">Undo</SubmitButton>}
      {state?.error && <span className="bad small">{state.error}</span>}
    </form>
  );
}

export function SetCostForm({ businessId, productId }: { businessId: string; productId: string }) {
  const [state, action] = useActionState(setCostFromAction, undefined);
  return (
    <form action={action} className="row">
      <input type="hidden" name="business_id" value={businessId} />
      <input type="hidden" name="product_id" value={productId} />
      <input type="text" name="cost" inputMode="decimal" placeholder="Cost per piece (₱)" aria-label="Cost per piece" style={{ width: 170, padding: "6px 8px" }} />
      <SubmitButton className="btn small pri" pendingText="Saving…">Save cost</SubmitButton>
      {state?.error && <span className="bad small">{state.error}</span>}
    </form>
  );
}

export function ModeForm({ businessId, agent, modes, current, askLabel }: { businessId: string; agent: string; modes: AgentMode[]; current: AgentMode; askLabel?: string }) {
  const [state, action] = useActionState(saveAgentMode, undefined);
  return (
    <form action={action} className="row" style={{ justifyContent: "flex-end", flexWrap: "nowrap" }}>
      <input type="hidden" name="business_id" value={businessId} />
      <input type="hidden" name="agent" value={agent} />
      <select name="mode" defaultValue={current} aria-label={`Mode for ${agent}`} style={{ width: "auto", padding: "6px 8px" }}>
        {modes.map((m) => <option key={m} value={m}>{m === "ask" && askLabel ? `On: ${askLabel.toLowerCase()}` : MODE_LABEL[m]}</option>)}
      </select>
      <SubmitButton className="btn small" pendingText="…">Save</SubmitButton>
      {state?.message && <span className="good small">✓</span>}
      {state?.error && <span className="bad small">{state.error}</span>}
    </form>
  );
}

export function HandoffForm({ businessId, current, canEdit }: { businessId: string; current: string[]; canEdit: boolean }) {
  const [state, action] = useActionState(saveHandoff, undefined);
  return (
    <form action={action} className="stack">
      <input type="hidden" name="business_id" value={businessId} />
      <div className="grid">
        {HANDOFF_TOPICS.map((t) => (
          <label key={t.key} className="row" style={{ margin: 0, fontWeight: 400 }}>
            <input type="checkbox" name="topic" value={t.key} defaultChecked={current.includes(t.key)} disabled={!canEdit} /> {t.label}
          </label>
        ))}
      </div>
      {canEdit && <div><SubmitButton className="btn small" pendingText="Saving…">Save</SubmitButton></div>}
      <FormMessage state={state} />
    </form>
  );
}
