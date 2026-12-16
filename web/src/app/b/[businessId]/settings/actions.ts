"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/FormMessage";
import { requireMembership } from "@/lib/auth";
import { pickBand, pickCategory, pickChannels } from "@/lib/options";

export async function saveSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  const businessId = String(formData.get("business_id"));
  const { supabase, role } = await requireMembership(businessId);
  if (role !== "owner" && role !== "admin") return { error: "Only the owner or an admin can change settings." };
  const name = String(formData.get("name") ?? "").trim();
  if (!name || name.length > 120) return { error: "Enter a shop name (120 characters max)." };

  const { error } = await supabase
    .from("businesses")
    .update({
      name,
      category: pickCategory(formData.get("category")),
      channels: pickChannels(formData.getAll("channels")),
      monthly_orders_band: pickBand(formData.get("orders")),
    })
    .eq("id", businessId);
  if (error) return { error: "Could not save. Please try again." };
  revalidatePath(`/b/${businessId}`, "layout");
  return { message: "Saved." };
}

export async function deleteBusiness(_prev: FormState, formData: FormData): Promise<FormState> {
  const businessId = String(formData.get("business_id"));
  const { supabase, role, business } = await requireMembership(businessId);
  if (role !== "owner") return { error: "Only the owner can delete the business." };
  if (String(formData.get("confirm") ?? "").trim() !== business.name) {
    return { error: `Type "${business.name}" exactly to confirm.` };
  }
  const { error } = await supabase.from("businesses").delete().eq("id", businessId);
  if (error) return { error: "Could not delete. Please try again." };
  redirect("/businesses");
}
