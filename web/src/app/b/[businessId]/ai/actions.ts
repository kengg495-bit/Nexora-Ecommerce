"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/components/FormMessage";
import { MANAGES, requireMembership, SETS_COSTS } from "@/lib/auth";
import { agentByKey, decides, HANDOFF_TOPICS, type AgentMode } from "@/lib/ai/agents";
import { pesoInputToCentavos } from "@/lib/money";

/** Approve, reject or undo an item in the AI feed. The database checks who may decide. */
export async function decideAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const businessId = String(formData.get("business_id"));
  const { supabase, role } = await requireMembership(businessId);
  const decision = String(formData.get("decision"));
  if (!["approved", "rejected", "undone"].includes(decision)) return { error: "Unknown choice." };
  const { data: item } = await supabase.from("ai_actions").select("audience").eq("id", String(formData.get("action_id"))).eq("business_id", businessId).maybeSingle();
  if (!item || !decides(role, item.audience as "team" | "money")) return { error: "You cannot decide this one." };
  const { error } = await supabase.rpc("decide_ai_action", {
    p_id: String(formData.get("action_id")),
    p_decision: decision,
    p_note: String(formData.get("note") ?? "").slice(0, 500) || null,
  });
  if (error) return { error: error.message.includes("already") ? "Someone already decided this." : "You cannot decide this one." };

  // COD Risk Check: "Buyer said YES" also moves a pending order to Confirmed.
  if (decision === "approved") {
    const { data: a } = await supabase.from("ai_actions").select("kind, ref_id").eq("id", String(formData.get("action_id"))).maybeSingle();
    if (a?.kind === "cod_confirm" && a.ref_id) {
      const { data: moved, error: moveError } = await supabase
        .from("orders")
        .update({ status: "confirmed" })
        .eq("id", a.ref_id)
        .eq("business_id", businessId)
        .eq("status", "pending")
        .select("id");
      revalidatePath(`/b/${businessId}`, "layout");
      if (moveError || !moved?.length) return { message: "Approved. The order was not Pending anymore, so its status was not changed." };
      return { message: "Approved. The order is now Confirmed and ready to pack." };
    }
  }
  revalidatePath(`/b/${businessId}`, "layout");
  return { message: "Done." };
}

/** Answers a "set cost" request: saves the cost; the database closes the request. */
export async function setCostFromAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const businessId = String(formData.get("business_id"));
  const { supabase, role } = await requireMembership(businessId);
  if (!SETS_COSTS.includes(role)) return { error: "Only the owner, an admin or finance can set costs." };
  let cost: number;
  try {
    cost = pesoInputToCentavos(formData.get("cost"));
  } catch {
    return { error: "Type the cost like 85.50" };
  }
  if (cost <= 0) return { error: "Enter the cost per piece." };
  const { error } = await supabase
    .from("products")
    .update({ unit_cost_centavos: cost })
    .eq("id", String(formData.get("product_id")))
    .eq("business_id", businessId);
  if (error) return { error: "Could not save the cost." };
  revalidatePath(`/b/${businessId}`, "layout");
  return { message: "Cost saved." };
}

export async function saveAgentMode(_prev: FormState, formData: FormData): Promise<FormState> {
  const businessId = String(formData.get("business_id"));
  const { supabase, role } = await requireMembership(businessId);
  if (!MANAGES.includes(role)) return { error: "Only the owner or an admin can change AI settings." };
  const agent = agentByKey(String(formData.get("agent")));
  const mode = String(formData.get("mode")) as AgentMode;
  if (!agent || agent.status !== "ai" || !agent.modes.includes(mode)) return { error: "That choice is not available." };
  const { error } = await supabase
    .from("ai_settings")
    .upsert({ business_id: businessId, agent: agent.key, mode, updated_at: new Date().toISOString() });
  if (error) return { error: "Could not save." };
  revalidatePath(`/b/${businessId}`, "layout");
  return { message: "Saved." };
}

export async function saveHandoff(_prev: FormState, formData: FormData): Promise<FormState> {
  const businessId = String(formData.get("business_id"));
  const { supabase, role } = await requireMembership(businessId);
  if (!MANAGES.includes(role)) return { error: "Only the owner or an admin can change AI settings." };
  const allowed = new Set<string>(HANDOFF_TOPICS.map((t) => t.key));
  const topics = formData.getAll("topic").map(String).filter((t) => allowed.has(t));
  const { error } = await supabase.from("businesses").update({ ai_handoff: topics }).eq("id", businessId);
  if (error) return { error: "Could not save." };
  revalidatePath(`/b/${businessId}/ai/settings`);
  return { message: "Saved." };
}
