"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/FormMessage";
import { CAN_WRITE, requireMembership } from "@/lib/auth";
import { planStep, type Step } from "@/lib/orders/orderFlow";

const STEPS: Step[] = ["confirm", "cancel", "book", "ship", "deliver", "rts", "got_back"];
/** Moves one order to its next step. Only if it is still where the person saw it (someone else may have moved it). */
export async function moveOrderAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const businessId = String(formData.get("business_id"));
  const { supabase, role } = await requireMembership(businessId);
  if (!CAN_WRITE.includes(role)) return { error: "Your role can view orders but not change them." };
  const step = String(formData.get("step")) as Step;
  if (!STEPS.includes(step)) return { error: "Unknown step." };

  const plan = planStep(step, {
    courier: String(formData.get("courier") ?? ""),
    tracking: String(formData.get("tracking") ?? ""),
    reason: String(formData.get("reason") ?? ""),
    condition: String(formData.get("condition") ?? ""),
    note: String(formData.get("note") ?? ""),
  }, new Date().toISOString());
  if (typeof plan === "string") return { error: plan };

  let q = supabase
    .from("orders")
    .update(plan.patch)
    .eq("id", String(formData.get("order_id")))
    .eq("business_id", businessId)
    .in("status", plan.from);
  if (plan.needsNotReturned) q = q.is("returned_at", null).is("return_condition", null);
  const { data, error } = await q.select("id");
  if (error) return { error: "Could not save. Try again." };
  revalidatePath(`/b/${businessId}`, "layout");
  // The card leaves its lane, so the result is shown at the top of the board.
  redirect(`/b/${businessId}/orders/board?done=${data?.length ? step : "stale"}`);
}
