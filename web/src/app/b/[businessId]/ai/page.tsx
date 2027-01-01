import type { Metadata } from "next";
import Link from "next/link";
import { CopyText, DecideButtons, SetCostForm } from "./AiForms";
import { NavIcon } from "@/components/NavIcon";
import { audiencesFor, MANAGES, requireMembership, SETS_COSTS } from "@/lib/auth";
import { agentByKey, AGENTS, decides, isWorking, usesRules } from "@/lib/ai/agents";
import { formatPeso } from "@/lib/money";

export const metadata: Metadata = { title: "AI feed" };

/** COD Risk Check stores its drafted buyer message after this prefix (see orders/new/actions.ts). */
const MESSAGE_PREFIX = "Message to send: ";

const STATUS: Record<string, { label: string; cls: string }> = {
  needs_ok: { label: "Needs your OK", cls: "pill warn" },
  done: { label: "Done by AI", cls: "pill good" },
  info: { label: "For your info", cls: "pill" },
  approved: { label: "Approved", cls: "pill good" },
  rejected: { label: "Dismissed", cls: "pill" },
  undone: { label: "Undone", cls: "pill" },
};

type Item = {
  id: string; agent: string; kind: string; status: string; audience: "team" | "money"; title: string;
  detail: string | null; why: string | null; effect_centavos: number | null; ref_id: string | null;
  created_at: string; decided_at: string | null;
};

export default async function AiFeedPage({ params, searchParams }: PageProps<"/b/[businessId]/ai">) {
  const { businessId } = await params;
  const sp = await searchParams;
  const { supabase, role, business } = await requireMembership(businessId);
  const view = sp.view === "all" ? "all" : "open";

  let q = supabase
    .from("ai_actions")
    .select("id, agent, kind, status, audience, title, detail, why, effect_centavos, ref_id, created_at, decided_at")
    .eq("business_id", business.id)
    .in("audience", audiencesFor(role))
    .order("created_at", { ascending: false })
    .limit(100);
  if (view === "open") q = q.eq("status", "needs_ok");
  const { data } = await q;
  const items = (data ?? []) as Item[];
  const { data: modes } = await supabase.from("ai_settings").select("agent, mode").eq("business_id", business.id);
  const modeOf = new Map((modes ?? []).map((m) => [m.agent, m.mode]));
  const live = AGENTS.filter(isWorking);
  const coming = AGENTS.filter((a) => !isWorking(a));
  const base = `/b/${business.id}`;

  return (
    <div className="stack">
      <div className="row between">
        <div>
          <h1 style={{ margin: 0 }}>AI feed</h1>
          <p className="muted" style={{ margin: "4px 0 0" }}>What your AI helpers did, and what is waiting for a person.</p>
        </div>
        {MANAGES.includes(role) && <Link className="btn small" href={`${base}/ai/settings`}>AI permissions</Link>}
      </div>

      <section className="section mint">
        <div className="section-h"><h2>Your AI team right now</h2></div>
        <div className="section-body">
          <div className="aiteam">
            {live.map((a) => {
              const off = a.status === "ai" && modeOf.get(a.key) === "off";
              return (
                <div key={a.key} className="aimember">
                  <span className="aiicon" style={{ background: a.color }}><NavIcon name={a.icon} /></span>
                  <div>
                    <b>{a.name}</b> <span className={off ? "pill" : "pill good"}>{a.status === "rules" ? "Working" : off ? "Off" : "On"}</span>
                    {usesRules(a) && <> <span className="pill">Rules · no AI cost</span></>}
                    <div className="small muted">{a.job}</div>
                    {a.where && <Link className="small" href={`${base}${a.where.path}`}>{a.where.label}</Link>}
                  </div>
                </div>
              );
            })}
            {coming.length > 0 && (
              <div className="aimember muted small">
                {coming.length} more {coming.length === 1 ? "helper is" : "helpers are"} coming: {coming.slice(0, 4).map((a) => a.name).join(", ")}{coming.length > 4 ? "…" : ""}
              </div>
            )}
          </div>
        </div>
      </section>

      <nav className="row" aria-label="Filter">
        <Link className={`btn small${view === "open" ? " pri" : ""}`} href={`${base}/ai`} aria-current={view === "open" ? "page" : undefined}>Needs your OK</Link>
        <Link className={`btn small${view === "all" ? " pri" : ""}`} href={`${base}/ai?view=all`} aria-current={view === "all" ? "page" : undefined}>Everything</Link>
      </nav>

      {!items.length ? (
        <p className="card muted">{view === "open" ? "Nothing is waiting for you. " : "No AI activity yet. "}
          {view === "open" && <Link href={`${base}/ai?view=all`}>See everything</Link>}
        </p>
      ) : (
        <div className="stack">
          {items.map((it) => {
            const a = agentByKey(it.agent);
            const st = STATUS[it.status] ?? { label: it.status, cls: "pill" };
            const canDecide = decides(role, it.audience);
            return (
              <article key={it.id} className="aicard" style={{ borderLeftColor: a?.color ?? "var(--line2)" }}>
                <div className="row between">
                  <div className="row" style={{ gap: 8 }}>
                    <span className="aiicon small" style={{ background: a?.color ?? "#888" }}><NavIcon name={a?.icon ?? "activity"} /></span>
                    <b>{a?.name ?? it.agent}</b>
                    <span className={st.cls}>{st.label}</span>
                  </div>
                  <span className="small muted">{new Date(it.created_at).toLocaleString("en-PH", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" })}</span>
                </div>
                <h3 style={{ margin: "8px 0 4px" }}>{it.title}</h3>
                {it.detail && <p style={{ margin: 0 }}>{it.detail}</p>}
                {it.effect_centavos !== null && <span className="pill good" style={{ marginTop: 6 }}>{formatPeso(it.effect_centavos)}</span>}
                {it.why && <details style={{ marginTop: 6 }}><summary className="small">Why?</summary><p className="small muted" style={{ margin: "4px 0 0" }}>{it.why}</p></details>}
                {it.kind === "cod_confirm" && it.detail?.startsWith(MESSAGE_PREFIX) && it.status === "needs_ok" && (
                  <div className="row" style={{ marginTop: 10 }}><CopyText text={it.detail.slice(MESSAGE_PREFIX.length)} /></div>
                )}
                {canDecide && (it.status === "needs_ok" || it.status === "done") && (
                  <div className="row" style={{ marginTop: 10 }}>
                    {it.kind === "set_cost" && it.status === "needs_ok" && it.ref_id && SETS_COSTS.includes(role) ? (
                      <SetCostForm businessId={business.id} productId={it.ref_id} />
                    ) : null}
                    <DecideButtons businessId={business.id} actionId={it.id}
                      status={it.kind === "set_cost" ? (it.status === "needs_ok" ? "dismiss_only" : it.status) : it.status}
                      approveLabel={it.kind === "cod_confirm" ? "Buyer said YES" : "Approve"} />
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
