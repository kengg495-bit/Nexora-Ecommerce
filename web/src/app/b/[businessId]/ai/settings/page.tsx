import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { HandoffForm, ModeForm } from "../AiForms";
import { NavIcon } from "@/components/NavIcon";
import { MANAGES, requireMembership } from "@/lib/auth";
import { AGENTS, aiMonthlyRuns, isWorking, MODE_LABEL, type AgentMode } from "@/lib/ai/agents";
import { aiEnabled } from "@/lib/ai/readOrder";

export const metadata: Metadata = { title: "What the AI may do" };

const daysAgo = (n: number) => new Date(Date.now() - n * 86400_000).toISOString();

export default async function AiSettingsPage({ params }: PageProps<"/b/[businessId]/ai/settings">) {
  const { businessId } = await params;
  const { supabase, role, business } = await requireMembership(businessId);
  if (!MANAGES.includes(role)) redirect(`/b/${business.id}/ai`);

  const [{ data: modes }, { data: biz }, { data: used }, { data: runs }] = await Promise.all([
    supabase.from("ai_settings").select("agent, mode").eq("business_id", business.id),
    supabase.from("businesses").select("ai_handoff").eq("id", business.id).single(),
    supabase.rpc("ai_runs_this_month", { p_business_id: business.id }),
    supabase.from("ai_runs").select("agent, ok, input_tokens, output_tokens").eq("business_id", business.id)
      .gte("created_at", daysAgo(30)).limit(5000),
  ]);
  const modeOf = new Map((modes ?? []).map((m) => [m.agent, m.mode as AgentMode]));
  const limit = aiMonthlyRuns(business.plan);
  const perAgent = new Map<string, number>();
  for (const r of runs ?? []) perAgent.set(r.agent, (perAgent.get(r.agent) ?? 0) + 1);
  const pct = Math.min(100, Math.round(((used ?? 0) / limit) * 100));

  return (
    <div className="stack">
      <div className="row between">
        <div>
          <h1 style={{ margin: 0 }}>What the AI may do</h1>
          <p className="muted" style={{ margin: "4px 0 0" }}>
            Choose, per helper, whether it asks first or acts and tells you. Money, prices and messages to buyers always follow these rules.
          </p>
        </div>
        <Link className="btn small" href={`/b/${business.id}/ai`}>← AI feed</Link>
      </div>

      {!aiEnabled() && (
        <p className="notice warn">
          The AI is not connected on this server yet. Meanwhile the Order Encoder has a free reader that works without AI. To connect one, add
          an Anthropic API key in Vercel (ANTHROPIC_API_KEY), a Google Gemini key (AI_PROVIDER=gemini and GEMINI_API_KEY),
          or run a free open-source model with Ollama (AI_PROVIDER=ollama).
        </p>
      )}

      <section className="section">
        <div className="section-h"><h2>AI use this month</h2></div>
        <div className="section-body stack">
          <div className="row between">
            <span><b>{(used ?? 0).toLocaleString()}</b> of {limit.toLocaleString()} AI tasks included in your plan</span>
            <span className="small muted">Resets on the 1st</span>
          </div>
          <div className="meter" role="meter" aria-valuemin={0} aria-valuemax={limit} aria-valuenow={used ?? 0} aria-label="AI tasks used">
            <span style={{ width: `${pct}%`, background: pct >= 90 ? "var(--bad)" : "var(--brand)" }} />
          </div>
          <p className="small muted" style={{ marginTop: 6 }}>Verity stops AI tasks at the limit and tells you; nothing is charged extra.</p>
        </div>
      </section>

      <section className="section lilac">
        <div className="section-h"><h2>Helpers</h2></div>
        <div className="section-body tablewrap">
          <table>
            <thead><tr><th>Helper</th><th>Works for</th><th style={{ textAlign: "right" }}>Last 30 days</th><th style={{ textAlign: "right" }}>Setting</th></tr></thead>
            <tbody>
              {AGENTS.map((a) => {
                const live = isWorking(a);
                const current = modeOf.get(a.key) ?? a.modes[0];
                return (
                  <tr key={a.key}>
                    <td>
                      <div className="row" style={{ flexWrap: "nowrap", alignItems: "flex-start" }}>
                        <span className="aiicon small" style={{ background: live ? a.color : "#b8bfd0" }}><NavIcon name={a.icon} /></span>
                        <div><b>{a.name}</b><div className="small muted">{a.job}</div></div>
                      </div>
                    </td>
                    <td className="small">{a.forWho}</td>
                    <td className="small" style={{ textAlign: "right" }}>
                      {a.status === "ai" ? `${perAgent.get(a.key) ?? 0} ${perAgent.get(a.key) === 1 ? "task" : "tasks"}` : a.status === "rules" ? "No AI cost" : "—"}
                    </td>
                    <td style={{ textAlign: "right" }}>
                      {a.status === "ai" ? (
                        <ModeForm businessId={business.id} agent={a.key} modes={a.modes} current={current} askLabel={a.askLabel} />
                      ) : a.status === "rules" && a.where ? (
                        <span className="stack" style={{ alignItems: "flex-end", gap: 2 }}>
                          <span className="pill good">Working · rules, no AI</span>
                          <Link className="small" href={`/b/${business.id}${a.where.path}`}>{a.where.label}</Link>
                        </span>
                      ) : (
                        <span className="pill">Coming soon · {a.modes.filter((m) => m !== "off").map((m) => MODE_LABEL[m]).join(" or ")}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="section apricot">
        <div className="section-h"><h2>Always hand to a person</h2></div>
        <div className="section-body stack">
          <p className="muted" style={{ margin: 0 }}>Whatever the setting above, the AI stops and passes these to your team.</p>
          <HandoffForm businessId={business.id} current={biz?.ai_handoff ?? []} canEdit />
        </div>
      </section>
    </div>
  );
}
