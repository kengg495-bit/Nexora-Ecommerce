"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/components/FormMessage";
import { requireMembership, SETS_COSTS } from "@/lib/auth";
import { pesoInputToCentavos } from "@/lib/money";

export async function saveProduct(_prev: FormState, formData: FormData): Promise<FormState> {
  const businessId = String(formData.get("business_id"));
  const { supabase, role } = await requireMembership(businessId);
  if (!SETS_COSTS.includes(role)) return { error: "Only the owner, an admin or finance can change prices and costs." };
  let price: number, cost: number;
  try {
    price = pesoInputToCentavos(formData.get("price"));
    cost = pesoInputToCentavos(formData.get("cost"));
  } catch {
    return { error: "Type amounts like 1299.50" };
  }
  if (price < 0 || cost < 0) return { error: "Amounts cannot be negative." };
  // The box is there only when weights can be read; empty means not set.
  const typed = formData.get("weight");
  const grams = String(typed ?? "").trim().replace(/\s*g$/i, "");
  if (grams && !(/^\d+$/.test(grams) && Number(grams) >= 1 && Number(grams) <= 100_000)) return { error: "Type the weight in grams, like 250." };
  const id = String(formData.get("product_id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (!id) {
    if (!name) return { error: "Enter a product name." };
    const { error } = await supabase.from("products").insert({
      business_id: businessId,
      name: name.slice(0, 200),
      sku: String(formData.get("sku") ?? "").trim() || null,
      selling_price_centavos: price,
      unit_cost_centavos: cost,
    });
    if (error) return { error: error.code === "23505" ? "That SKU is already used." : "Could not save." };
  } else {
    const { error } = await supabase
      .from("products")
      .update({ selling_price_centavos: price, unit_cost_centavos: cost, ...(typed === null ? {} : { weight_grams: grams ? Number(grams) : null }) })
      .eq("id", id)
      .eq("business_id", businessId);
    if (error) return { error: "Could not save." };
  }
  revalidatePath(`/b/${businessId}`, "layout");
  return { message: "Saved." };
}
