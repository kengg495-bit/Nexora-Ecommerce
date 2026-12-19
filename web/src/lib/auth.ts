import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

import type { Job, Role } from "@/lib/roles";

export { CAN_WRITE, JOB_HELP, JOB_LABEL, MANAGES, ROLE_HELP, ROLE_LABEL, SEES_MONEY, SETS_COSTS, type Job, type Role } from "@/lib/roles";

/** Only a safe, same-site path is allowed as a redirect target. */
export function safeNext(next: unknown, fallback = "/businesses") {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}

// cache(): the layout and the page of one request share a single login check and a single
// membership query, instead of asking Supabase twice. Each new request still checks again.
export const getUser = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return { supabase, user: data.user };
});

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

export const myBusinesses = cache(async () => {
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
});

/** The signed-in user's role in a business, or a redirect if they are not a member. */
export async function requireMembership(businessId: string) {
  const { supabase, user, list } = await myBusinesses();
  const current = list.find((m) => m.business.id === businessId);
  if (!current) redirect("/businesses");
  return { supabase, user, list, role: current.role, job: current.job, business: current.business };
}
