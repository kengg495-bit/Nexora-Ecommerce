"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/components/FormMessage";
import { MANAGES, requireMembership } from "@/lib/auth";
import { MAX_SETTING_DAYS, parseDays } from "@/lib/restock";

/** How long the supplier takes, and how many days new stock should last. Owner and admin only. */
export async function saveRestockDays(_prev: FormState, formData: FormData): Promise<FormState> {
  const businessId = String(formData.get("business_id"));
  const { supabase, role } = await requireMembership(businessId);
  if (!MANAGES.includes(role)) return { error: "Only the owner or an admin can change this." };
  const supplier = parseDays(formData.get("supplier_days"), 0);
  const keep = parseDays(formData.get("keep_days"), 1);
  if (supplier === null) return { error: `Supplier days: type a whole number from 0 to ${MAX_SETTING_DAYS}.` };
  if (keep === null) return { error: `Days to keep: type a whole number from 1 to ${MAX_SETTING_DAYS}.` };
  const { data, error } = await supabase.from("products").update({ supplier_days: supplier, restock_keep_days: keep })
    .eq("id", String(formData.get("product_id"))).eq("business_id", businessId).select("id");
  if (error || !data?.length) return { error: "Could not save. Try again." };
  revalidatePath(`/b/${businessId}/restock`);
  return { message: "Saved." };
}
