"use client";

import { useActionState, useState } from "react";
import { cancelInvite, changeRole, createInvite, removeMember } from "./actions";
import { FormMessage } from "@/components/FormMessage";
import { SubmitButton } from "@/components/SubmitButton";
import { JOB_LABEL, ROLE_LABEL, type Job, type Role } from "@/lib/roles";

// One list for role and job: staff come in two jobs.
const INVITE_CHOICES: { value: string; label: string }[] = [
  { value: "staff:encoder", label: `Staff · ${JOB_LABEL.encoder}` },
  { value: "staff:creative", label: `Staff · ${JOB_LABEL.creative}` },
  { value: "staff", label: "Staff · No job yet" },
  { value: "finance", label: ROLE_LABEL.finance },
  { value: "admin", label: ROLE_LABEL.admin },
  { value: "viewer", label: ROLE_LABEL.viewer },
  { value: "partner", label: ROLE_LABEL.partner },
];
export const roleValue = (role: Role, job: Job | null) => (role === "staff" && job ? `staff:${job}` : role);

export function InviteForm({ businessId }: { businessId: string }) {
  const [state, action] = useActionState(createInvite, undefined);
  const [copied, setCopied] = useState(false);
  return (
    <form action={action} className="card stack">
      <h2>Invite someone</h2>
      <input type="hidden" name="business_id" value={businessId} />
      <div className="row" style={{ alignItems: "flex-end" }}>
        <div style={{ flex: "2 1 220px" }}>
          <label htmlFor="invite-email">Their email</label>
          <input id="invite-email" name="email" type="email" required placeholder="maria@gmail.com" />
        </div>
        <div style={{ flex: "1 1 160px" }}>
          <label htmlFor="invite-role">Role</label>
          <select id="invite-role" name="role" defaultValue="staff:encoder">
            {INVITE_CHOICES.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
        </div>
        <div>
          <SubmitButton className="btn pri" pendingText="Creating…">Create invite link</SubmitButton>
        </div>
      </div>
      <FormMessage state={state} />
      {state?.link && (
        <div className="row">
          <input type="text" readOnly value={state.link} aria-label="Invite link" style={{ flex: 1 }} onFocus={(e) => e.currentTarget.select()} />
          <button
            type="button"
            className="btn"
            onClick={async () => {
              await navigator.clipboard.writeText(state.link!);
              setCopied(true);
            }}
          >
            {copied ? "Copied" : "Copy link"}
          </button>
        </div>
      )}
    </form>
  );
}

export function CancelInviteButton({ businessId, inviteId }: { businessId: string; inviteId: string }) {
  const [state, action] = useActionState(cancelInvite, undefined);
  return (
    <form action={action}>
      <input type="hidden" name="business_id" value={businessId} />
      <input type="hidden" name="invite_id" value={inviteId} />
      {state?.error ? <span className="bad small">{state.error}</span> : null}
      <SubmitButton className="btn small danger" pendingText="…">Cancel</SubmitButton>
    </form>
  );
}

export function MemberControls({ businessId, userId, role, job, isSelf }: { businessId: string; userId: string; role: Role; job: Job | null; isSelf: boolean }) {
  const [roleState, roleAction] = useActionState(changeRole, undefined);
  const [removeState, removeAction] = useActionState(removeMember, undefined);
  const error = roleState?.error ?? removeState?.error;
  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: "flex-end" }}>
        <form action={roleAction} className="row">
          <input type="hidden" name="business_id" value={businessId} />
          <input type="hidden" name="user_id" value={userId} />
          <select name="role" defaultValue={roleValue(role, job)} aria-label="Role" style={{ width: "auto", padding: "6px 8px" }}>
            {[{ value: "owner", label: ROLE_LABEL.owner }, ...INVITE_CHOICES].map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
          <SubmitButton className="btn small" pendingText="…">Save</SubmitButton>
        </form>
        {!isSelf && (
          <form
            action={removeAction}
            onSubmit={(e) => {
              if (!confirm("Remove this person from the business?")) e.preventDefault();
            }}
          >
            <input type="hidden" name="business_id" value={businessId} />
            <input type="hidden" name="user_id" value={userId} />
            <SubmitButton className="btn small danger" pendingText="…">Remove</SubmitButton>
          </form>
        )}
      </div>
      {error && <p className="bad small" role="alert" style={{ textAlign: "right", margin: 0 }}>{error}</p>}
    </div>
  );
}
