"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/components/FormMessage";
import { CAN_WRITE, requireMembership } from "@/lib/auth";
import { planStep, type Step } from "@/lib/orderFlow";

const STEPS: Step[] = ["confirm", "cancel", "ship", "deliver", "rts", "got_back"];
const DONE: Record<Step, string> = {
  confirm: "Confirmed. It is in To pack and ship.",
  cancel: "Cancelled.",
  ship: "Shipped. It is in On the way.",
  deliver: "Delivered. 🎉",
  rts: "Marked as returning.",
  got_back: "Saved.",
};

/** Moves one order to its next step. Only if it is still where the person saw it (someone else may have moved it). */
export async function moveOrderAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const businessId = String(formData.get("business_id"));
  const { supabase, role } = await requireMembership(businessId);
  if (!CAN_WRITE.includes(role)) return { error: "Your role can only look at orders." };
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
  if (!data?.length) {
    revalidatePath(`/b/${businessId}`, "layout");
    return { error: "Someone already moved this order. The board is refreshed." };
  }
  revalidatePath(`/b/${businessId}`, "layout");
  return { message: DONE[step] };
}
