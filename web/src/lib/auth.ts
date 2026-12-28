import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

import type { Job, Role } from "@/lib/roles";
import { effectiveView, VIEW_COOKIE } from "@/lib/viewAs";

export { audiencesFor, CAN_WRITE, JOB_HELP, JOB_LABEL, MANAGES, ROLE_HELP, ROLE_LABEL, SEES_MONEY, SETS_COSTS, type Job, type Role } from "@/lib/roles";

/** Only a safe, same-site path is allowed as a redirect target. */
export function safeNext(next: unknown, fallback = "/businesses") {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}

/** The signed-in person, from their login token. Only what the app uses. */
export type SessionUser = { id: string; email: string | null; user_metadata: Record<string, unknown> };

/**
 * Who is signed in. getClaims checks the login token on this server (no trip to Supabase Auth) when the
 * project signs tokens with an asymmetric key; with the older shared secret it asks Auth, like getUser did.
 * The name and email come from the token, so a change shows after the next token refresh (within an hour).
 */
export async function getUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const c = data?.claims;
  const user: SessionUser | null = c?.sub
    ? { id: c.sub, email: typeof c.email === "string" ? c.email : null, user_metadata: (c.user_metadata as Record<string, unknown>) ?? {} }
    : null;
  return { supabase, user };
}

export async function requireUser(next = "/businesses") {
  const { supabase, user } = await getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return { supabase, user };
}

export type Business = {
  id: string;
  name: string;
  plan: string;
  trial_ends_at: string | null;
  category: string | null;
  channels: string[];
  monthly_orders_band: string | null;
  collection_fee_bps: number;
  est_delivery_rate_bps: number;
  rts_fee_bps: number;
};

export async function myBusinesses() {
  const { supabase, user } = await requireUser();
  const { data } = await supabase
    .from("business_members")
    .select("role, job, businesses(id, name, plan, trial_ends_at, category, channels, monthly_orders_band, collection_fee_bps, est_delivery_rate_bps, rts_fee_bps)")
    .eq("user_id", user.id)
    .order("created_at");
  const list = (data ?? [])
    .map((m) => ({ role: m.role as Role, job: (m.job ?? null) as Job | null, business: m.businesses as unknown as Business | null }))
    .filter((m): m is { role: Role; job: Job | null; business: Business } => Boolean(m.business));
  return { supabase, user, list };
}

/**
 * The signed-in user's role in a business, or a redirect if they are not a member. An owner using "View as"
 * gets the role they picked, so every page and action follows it; `realRole` stays the true one.
 */
export async function requireMembership(businessId: string) {
  const { supabase, user, list } = await myBusinesses();
  const current = list.find((m) => m.business.id === businessId);
  if (!current) redirect("/businesses");
  const view = effectiveView(current, businessId, (await cookies()).get(VIEW_COOKIE)?.value);
  return { supabase, user, list, role: view.role, job: view.job, realRole: current.role, business: current.business };
}
