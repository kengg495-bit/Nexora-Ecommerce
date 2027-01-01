"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/components/FormMessage";
import { cleanCampaign } from "@/lib/adsAnalyst";
import { CAN_WRITE, requireMembership } from "@/lib/auth";

/** Sets, corrects or (when empty) removes the campaign tag of one order. */
export async function tagOrder(_prev: FormState, formData: FormData): Promise<FormState> {
  const businessId = String(formData.get("business_id"));
  const { supabase, role } = await requireMembership(businessId);
  if (!CAN_WRITE.includes(role)) return { error: "Your role can view orders but not change them." };
  const campaign = cleanCampaign(formData.get("campaign")) || null;
  const { data, error } = await supabase.from("orders").update({ campaign })
    .eq("id", String(formData.get("order_id"))).eq("business_id", businessId).select("id");
  if (error || !data?.length) return { error: "Could not save. Try again." };
  revalidatePath(`/b/${businessId}`, "layout");
  return { message: campaign ? "Tag saved." : "Tag removed." };
}
