import "server-only";
import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { agentByKey, aiMonthlyRuns, LIVE_PHASE, type AgentMode } from "@/lib/ai/agents";

// One door for every AI call: checks the helper is live and switched on, checks the monthly
// allowance, runs it, and logs tokens to ai_runs (whether it worked or not).

export type Usage = { model: string; input_tokens: number; output_tokens: number };
export class AgentBlocked extends Error {}

/** The mode the owner chose for a helper; "ask" when never set. */
export async function agentMode(supabase: SupabaseClient, businessId: string, agent: string): Promise<AgentMode> {
  const { data } = await supabase.from("ai_settings").select("mode").eq("business_id", businessId).eq("agent", agent).maybeSingle();
  return (data?.mode as AgentMode) ?? "ask";
}

export async function runAgent<T>(
  ctx: { supabase: SupabaseClient; businessId: string; plan: string; agent: string },
  work: () => Promise<{ result: T; usage: Usage | null }>,
): Promise<T> {
  const { supabase, businessId, plan, agent } = ctx;
  const def = agentByKey(agent);
  if (!def || def.phase > LIVE_PHASE) throw new AgentBlocked("This AI helper is not available yet.");
  // Both checks at once: each is a trip to the database, and the person is waiting.
  const [mode, { data: used }] = await Promise.all([
    agentMode(supabase, businessId, agent),
    supabase.rpc("ai_runs_this_month", { p_business_id: businessId }),
  ]);
  if (mode === "off") {
    throw new AgentBlocked(`${def.name} is switched off. An owner or admin can turn it on in AI settings.`);
  }
  if ((used ?? 0) >= aiMonthlyRuns(plan)) {
    throw new AgentBlocked("This month's AI allowance is used up. It resets on the 1st, or upgrade the plan.");
  }

  const log = (ok: boolean, usage: Usage | null) =>
    supabase.from("ai_runs").insert({
      business_id: businessId,
      agent,
      ok,
      model: usage?.model ?? null,
      input_tokens: usage?.input_tokens ?? 0,
      output_tokens: usage?.output_tokens ?? 0,
    });

  // The log is written after the answer is sent, so the person does not wait for it.
  try {
    const { result, usage } = await work();
    after(async () => { await log(true, usage); });
    return result;
  } catch (e) {
    after(async () => { await log(false, null); });
    throw e;
  }
}
