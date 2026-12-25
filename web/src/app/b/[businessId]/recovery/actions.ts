"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/components/FormMessage";
import { requireMembership, SETS_COSTS } from "@/lib/auth";
import { parseMoney } from "@/lib/money";
import { RECOVERY_KINDS } from "@/lib/profit/recovery";

const KINDS: string[] = RECOVERY_KINDS;
const STATUSES = ["filed", "won", "lost", "dismissed", "todo"];

/** Records what happened to a claim. The database checks the role again (owner, admin, finance). */
export async function setClaimAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const businessId = String(formData.get("business_id"));
  const { supabase, role } = await requireMembership(businessId);
  if (!SETS_COSTS.includes(role)) return { error: "Only the owner, an admin or finance can update claims." };

  const kind = String(formData.get("kind"));
  const status = String(formData.get("status"));
  if (!KINDS.includes(kind) || !STATUSES.includes(status)) return { error: "Unknown choice." };

  let amount: number | null = null;
  const typed = String(formData.get("amount") ?? "").trim();
  if (typed) {
    try {
      amount = parseMoney(typed);
    } catch {
      amount = null;
    }
    if (!amount || amount < 0) return { error: "Type the amount in pesos, like 980 or 980.50." };
  }

  const { error } = await supabase.rpc("set_recovery_claim", {
    p_business_id: businessId,
    p_order_id: String(formData.get("order_id")),
    p_kind: kind,
    p_status: status === "todo" ? null : status,
    p_amount_centavos: amount,
    p_note: String(formData.get("note") ?? "").slice(0, 300) || null,
  });
  if (error) return { error: error.message.includes("amount received") ? "Type the amount you received." : "Could not save. Try again." };
  revalidatePath(`/b/${businessId}`, "layout");
  const done: Record<string, string> = {
    filed: "Saved as filed. Mark it Won when the money arrives.",
    won: "Saved. Nice, money back! 🎉",
    lost: "Saved as not approved.",
    dismissed: "Saved. It will not show in To do.",
    todo: "Moved back to To do.",
  };
  return { message: done[status] };
}
