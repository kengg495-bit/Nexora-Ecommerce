"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/FormMessage";
import { requireMembership } from "@/lib/auth";
import { pickBand, pickCategory, pickChannels } from "@/lib/options";
import { PHOTO_BUCKET } from "@/lib/packingPhoto";
import { parseFeePercent, parseOrderFee } from "@/lib/platformFees";
import { parseShipDetails } from "@/lib/shipDetails";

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
  // Packing photos are files, not rows: remove them first so they do not stay in storage.
  const { data: photos } = await supabase.from("orders").select("packing_photo_path")
    .eq("business_id", businessId).not("packing_photo_path", "is", null).limit(5000);
  const paths = (photos ?? []).map((r) => r.packing_photo_path as string);
  for (let i = 0; i < paths.length; i += 500) await supabase.storage.from(PHOTO_BUCKET).remove(paths.slice(i, i + 500));
  const { error } = await supabase.from("businesses").delete().eq("id", businessId);
  if (error) return { error: "Could not delete. Please try again." };
  redirect("/businesses");
}

/** "2.5" (percent) -> 250 basis points; null when not a number in range. */
function percentToBps(v: FormDataEntryValue | null, max: number) {
  const s = String(v ?? "").trim().replace("%", "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [w, f = ""] = s.split(".");
  const bps = Number(w) * 100 + Number((f + "00").slice(0, 2));
  return bps <= max ? bps : null;
}

export async function saveEstimateRules(_prev: FormState, formData: FormData): Promise<FormState> {
  const businessId = String(formData.get("business_id"));
  const { supabase, role } = await requireMembership(businessId);
  if (role !== "owner" && role !== "admin") return { error: "Only the owner or an admin can change these." };
  const fee = percentToBps(formData.get("collection_fee"), 10000);
  const delivery = percentToBps(formData.get("delivery_rate"), 10000);
  const rts = percentToBps(formData.get("rts_fee"), 30000);
  if (fee === null || delivery === null || rts === null) return { error: "Use numbers like 2.5 (percent)." };
  const { error } = await supabase
    .from("businesses")
    .update({ collection_fee_bps: fee, est_delivery_rate_bps: delivery, rts_fee_bps: rts })
    .eq("id", businessId);
  if (error) return { error: "Could not save." };
  revalidatePath(`/b/${businessId}`, "layout");
  return { message: "Saved. Every estimate now uses these numbers." };
}

export async function savePlatformFees(_prev: FormState, formData: FormData): Promise<FormState> {
  const businessId = String(formData.get("business_id"));
  const { supabase, role } = await requireMembership(businessId);
  if (role !== "owner" && role !== "admin") return { error: "Only the owner or an admin can change these." };
  const fees = {
    shopee_fee_bps: parseFeePercent(formData.get("shopee_fee")),
    shopee_order_fee_centavos: parseOrderFee(formData.get("shopee_order_fee")),
    tiktok_fee_bps: parseFeePercent(formData.get("tiktok_fee")),
    tiktok_order_fee_centavos: parseOrderFee(formData.get("tiktok_order_fee")),
  };
  if (Object.values(fees).some((v) => v === null)) {
    return { error: "Use a percent from 0 to 50 (like 12.74) and a per-order fee from ₱0 to ₱1,000." };
  }
  const { error } = await supabase.from("businesses").update(fees).eq("id", businessId);
  if (error) return { error: "Could not save." };
  revalidatePath(`/b/${businessId}`, "layout");
  return { message: "Saved. Shopee and TikTok Shop orders without a fee now use these rates." };
}

/** What Verity asks once, so every courier booking already has its answers. */
export async function saveShipDetails(_prev: FormState, formData: FormData): Promise<FormState> {
  const businessId = String(formData.get("business_id"));
  const { supabase, role } = await requireMembership(businessId);
  if (role !== "owner" && role !== "admin") return { error: "Only the owner or an admin can change these." };
  const values = Object.fromEntries([...formData].filter(([k, v]) => k.startsWith("ship_") && typeof v === "string")) as Record<string, string>;
  const ship = parseShipDetails((k) => values[k] ?? "");
  if (typeof ship === "string") return { error: ship, values };
  const { error } = await supabase.from("businesses")
    .update({ ship_from: ship.sender, parcel_weight_grams: ship.weightGrams, parcel_category: ship.category })
    .eq("id", businessId);
  if (error) return { error: "Could not save. Please try again.", values };
  revalidatePath(`/b/${businessId}`, "layout");
  return { message: "Saved. Every booking now uses these.", values };
}

export async function saveDailyBrief(_prev: FormState, formData: FormData): Promise<FormState> {
  const businessId = String(formData.get("business_id"));
  const { supabase, role } = await requireMembership(businessId);
  if (!["owner", "admin", "finance"].includes(role)) return { error: "The Daily Brief is for owners, admins and finance." };
  const on = formData.get("daily_brief") === "on";
  const { error } = await supabase.rpc("set_daily_brief", { p_business_id: businessId, p_on: on });
  if (error) return { error: "Could not save right now. Try again." };
  revalidatePath(`/b/${businessId}/settings`);
  return { message: on ? "You will get the Daily Brief every morning." : "The Daily Brief is off for you." };
}
