// "View as": the owner sees and uses a business the way a team member would, from one account. It can only
// lower what the owner may do, only in the business it was picked for, and it ends when the browser closes.
import { JOB_LABEL, ROLE_LABEL, type Job, type Role } from "./roles.ts";

export const VIEW_COOKIE = "vview";

export type View = { role: Role; job: Job | null };

/** What the owner can pick, in the order of the list. Same values as the Team page ("staff:encoder"). */
export const VIEWS: { value: string; label: string }[] = [
  { value: "admin", label: ROLE_LABEL.admin },
  { value: "finance", label: ROLE_LABEL.finance },
  { value: "staff:encoder", label: `Staff · ${JOB_LABEL.encoder}` },
  { value: "staff:creative", label: `Staff · ${JOB_LABEL.creative}` },
  { value: "viewer", label: ROLE_LABEL.viewer },
  { value: "partner", label: ROLE_LABEL.partner },
];

export const viewCookie = (businessId: string, value: string) => `${businessId}~${value}`;

export const viewValue = (v: View) => (v.job ? `${v.role}:${v.job}` : v.role);

/** The role to use: the real one, unless the real owner picked a view for this business. */
export function effectiveView(real: View, businessId: string, cookie: string | undefined): View {
  if (real.role !== "owner" || !cookie) return real;
  const [bid, value] = cookie.split("~");
  if (bid !== businessId || !VIEWS.some((v) => v.value === value)) return real;
  const [role, job] = value.split(":");
  return { role: role as Role, job: (job as Job | undefined) ?? null };
}
