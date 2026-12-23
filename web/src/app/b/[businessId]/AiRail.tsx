import Link from "next/link";
import { DecideButtons } from "./ai/AiForms";
import { TeamChat, type ChatMessage } from "./TeamChat";
import { NavIcon } from "@/components/NavIcon";
import { agentByKey, AGENTS, decides, isWorking } from "@/lib/ai/agents";
import type { Role } from "@/lib/roles";

export type RailItem = {
  id: string; agent: string; kind: string; status: string; audience: "team" | "money"; title: string; created_at: string;
};

const STATUS: Record<string, { label: string; cls: string }> = {
  needs_ok: { label: "Needs your OK", cls: "pill warn" },
  done: { label: "Done", cls: "pill good" },
  info: { label: "For your info", cls: "pill" },
  approved: { label: "Approved", cls: "pill good" },
  rejected: { label: "Dismissed", cls: "pill" },
  undone: { label: "Undone", cls: "pill" },
};

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-PH", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" });

/** The right-hand Verity AI panel: the AI team, what waits for a person, and the latest work. Real data only. */
export function AiRail({ base, businessId, businessName, role, items, waiting, doneToday, runsThisMonth, chat, me, names, canPost }: {
  base: string; businessId: string; businessName: string; role: Role; items: RailItem[];
  waiting: number; doneToday: number; runsThisMonth: number | null;
  chat: ChatMessage[] | null; me: string; names: Record<string, string>; canPost: boolean;
}) {
  const team = AGENTS.filter(isWorking);
  return (
    <>
      <div className="rail-h">
        <div className="row" style={{ gap: 10, flexWrap: "nowrap" }}>
          <span className="orb" aria-hidden="true" />
          <div>
            <b>Verity AI</b>
            <small>{team.length} helpers working for {businessName}</small>
          </div>
        </div>
        <div className="rail-stats">
          <div><b>{waiting}</b><span>Need your OK</span></div>
          <div><b>{doneToday}</b><span>Done today</span></div>
          <div><b>{runsThisMonth ?? "—"}</b><span>AI tasks this month</span></div>
        </div>
        <div className="rail-team" aria-label="Your AI helpers">
          {team.map((a) => (
            <span key={a.key} className="aiicon small" style={{ background: a.color }} title={`${a.name}: ${a.job}`}>
              <NavIcon name={a.icon} />
            </span>
          ))}
        </div>
      </div>
      {chat && (
        <TeamChat businessId={businessId} base={base} me={me} names={names} messages={chat} canPost={canPost}
          helpers={AGENTS.map(({ key, color, icon }) => ({ key, color, icon }))} />
      )}
      <div className="rail-feed">
        <h2 className="rail-title">Latest from your helpers</h2>
        {!items.length ? (
          <p className="small muted">Nothing yet. Your AI helpers post here when they finish a task or need your OK.</p>
        ) : (
          <ul className="rail-list">
            {items.map((it) => {
              const a = agentByKey(it.agent);
              const st = STATUS[it.status] ?? { label: it.status, cls: "pill" };
              // Items that need a form or a message to copy are reviewed on the AI feed page.
              const quick = it.status === "needs_ok" && decides(role, it.audience) && it.kind !== "set_cost" && it.kind !== "cod_confirm";
              return (
                <li key={it.id} className="rail-item" style={{ borderLeftColor: a?.color ?? "var(--line2)" }}>
                  <div className="row between" style={{ gap: 6 }}>
                    <span className="small"><b>{a?.name ?? it.agent}</b></span>
                    <span className={st.cls}>{st.label}</span>
                  </div>
                  <p className="rail-text">{it.title}</p>
                  <div className="row between" style={{ gap: 6 }}>
                    <span className="small muted">{when(it.created_at)}</span>
                    {it.status === "needs_ok" && !quick && <Link className="small" href={`${base}/ai`}>Review</Link>}
                  </div>
                  {quick && (
                    <DecideButtons businessId={businessId} actionId={it.id} status="needs_ok" />
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <Link className="btn small block" href={`${base}/ai`}>Open the AI feed</Link>
      </div>
    </>
  );
}
