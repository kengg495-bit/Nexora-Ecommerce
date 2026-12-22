"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireMembership } from "@/lib/auth";

/** Hides the Getting started checklist for this business on this browser. */
export async function hideChecklist(businessId: string) {
  const { business } = await requireMembership(businessId);
  (await cookies()).set(`vchk_${business.id}`, "hidden", { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", httpOnly: true });
  revalidatePath(`/b/${business.id}`);
}
