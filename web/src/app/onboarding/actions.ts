"use server";

import { redirect } from "next/navigation";
import type { FormState } from "@/components/FormMessage";
import { requireUser } from "@/lib/auth";
import { pickBand, pickCategory, pickChannels, WAITLIST_NEEDS } from "@/lib/options";

export async function createBusiness(_prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireUser("/onboarding");
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "Enter your shop name." };
  if (name.length > 120) return { error: "Shop name is too long (120 characters max)." };

  const { data, error } = await supabase.rpc("create_business", {
    p_name: name,
    p_category: pickCategory(formData.get("category")),
    p_channels: pickChannels(formData.getAll("channels")),
    p_monthly_orders_band: pickBand(formData.get("orders")),
  });
  if (error || !data) return { error: "Could not create your shop. Please try again." };
  redirect(`/b/${data}`);
}

export async function joinWaitlist(_prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireUser("/onboarding");
  const type = String(formData.get("business_type") ?? "");
  if (!["logistics", "clinic", "real_estate"].includes(type)) return { error: "Pick a business type." };
  const needs = formData
    .getAll("needs")
    .filter((v): v is string => typeof v === "string" && (WAITLIST_NEEDS as readonly string[]).includes(v));

  const { error } = await supabase.from("waitlist").insert({
    business_type: type,
    business_name: String(formData.get("business_name") ?? "").trim().slice(0, 120) || null,
    city: String(formData.get("city") ?? "").trim().slice(0, 80) || null,
    needs,
  });
  if (error) return { error: "Could not save. Please try again." };
  return { message: "You are on the list. We will email you when Verity is ready for your business." };
}
