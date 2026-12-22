"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/components/FormMessage";
import { requireMembership } from "@/lib/auth";
import { countMessage, parseQty, STOCK_ROLES } from "@/lib/stock";

const canChange = (role: string) => (STOCK_ROLES as readonly string[]).includes(role);

const KINDS = ["count", "received", "adjust"] as const;
type Kind = (typeof KINDS)[number];

// Database messages people can act on; anything else becomes a generic error.
const KNOWN = ["your role cannot change stock", "count this product first", "type how many", "say why", "a count cannot be below 0", "type a number"];

/** Count, receive or adjust one product. The database checks the role and logs the move. */
export async function recordStockAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const businessId = String(formData.get("business_id"));
  const { supabase, role } = await requireMembership(businessId);
  if (!canChange(role)) return { error: "Your role can view stock but not change it." };
  const kind = String(formData.get("kind")) as Kind;
  if (!KINDS.includes(kind)) return { error: "Unknown step." };
  let qty = parseQty(formData.get("qty"));
  if (qty === null) return { error: "Type a whole number." };
  if (kind === "adjust" && String(formData.get("direction")) === "out") qty = -Math.abs(qty);
  const name = String(formData.get("name") ?? "This product").slice(0, 200);

  const { data, error } = await supabase.rpc("record_stock", {
    p_business_id: businessId,
    p_product_id: String(formData.get("product_id")),
    p_kind: kind,
    p_qty: qty,
    p_note: String(formData.get("note") ?? "").slice(0, 200) || null,
  });
  if (error) {
    const known = KNOWN.find((k) => error.message.includes(k));
    return { error: known ? error.message.charAt(0).toUpperCase() + error.message.slice(1) + "." : "Could not save. Try again." };
  }
  revalidatePath(`/b/${businessId}`, "layout");
  const r = data as { before: number; change: number; after: number; first_count: boolean };
  if (kind === "count") return { message: countMessage(r, name) };
  return { message: `${name}: now ${r.after} on hand.` };
}

/** The number at which a product counts as low. */
export async function setLowAtAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const businessId = String(formData.get("business_id"));
  const { supabase, role } = await requireMembership(businessId);
  if (!canChange(role)) return { error: "Your role can view stock but not change it." };
  const qty = parseQty(formData.get("low_at"));
  if (qty === null || qty < 0) return { error: "Type 0 or more." };
  const { data, error } = await supabase.from("products").update({ low_stock_at: qty })
    .eq("id", String(formData.get("product_id"))).eq("business_id", businessId).select("id");
  if (error || !data?.length) return { error: "Could not save. Try again." };
  revalidatePath(`/b/${businessId}`, "layout");
  return { message: `Alert at ${qty}.` };
}
