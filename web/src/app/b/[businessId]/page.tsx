import Link from "next/link";
import { requireMembership, ROLE_HELP, ROLE_LABEL } from "@/lib/auth";
import { channelLabel } from "@/lib/options";

function daysLeft(iso: string | null) {
  if (!iso) return null;
  return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000));
}

export default async function BusinessHome({ params }: PageProps<"/b/[businessId]">) {
  const { businessId } = await params;
  const { supabase, user, role, business } = await requireMembership(businessId);
  const { data: team } = await supabase.rpc("team_members", { p_business_id: business.id });
  const left = business.plan === "trial" ? daysLeft(business.trial_ends_at) : null;
  const firstName = String(user.user_metadata?.full_name ?? user.user_metadata?.name ?? "").split(" ")[0];
  const base = `/b/${business.id}`;

  const steps = [
    { done: true, label: "Create your shop", href: null },
    { done: (team?.length ?? 0) > 1, label: "Invite your team or partner", href: role === "owner" ? `${base}/team` : null },
    { done: false, label: "Connect Shopee, TikTok Shop or upload your orders", href: null, soon: true },
    { done: false, label: "Add product costs to see real profit", href: null, soon: true },
  ];

  return (
    <div className="stack">
      <h1>Hi{firstName ? ` ${firstName}` : ""} 👋</h1>
      {left !== null && (
        <p className="notice">
          Free trial: <b>{left} {left === 1 ? "day" : "days"} left</b>. Everything is unlocked while you try it.
        </p>
      )}

      <div className="card stack">
        <h2>Get set up</h2>
        <ol style={{ margin: 0, paddingLeft: 20 }}>
          {steps.map((s) => (
            <li key={s.label} style={{ marginBottom: 8 }}>
              <span className={s.done ? "good" : undefined}>{s.done ? "✓ " : ""}</span>
              {s.href && !s.done ? <Link href={s.href}>{s.label}</Link> : s.label}
              {s.soon && <> <span className="pill">Coming next</span></>}
            </li>
          ))}
        </ol>
      </div>

      <div className="grid">
        <div className="card">
          <h3>Your role</h3>
          <p><span className="pill brand">{ROLE_LABEL[role]}</span></p>
          <p className="muted small">{ROLE_HELP[role]}</p>
        </div>
        <div className="card">
          <h3>Where you sell</h3>
          <p className="muted small">
            {business.channels.length ? business.channels.map(channelLabel).join(", ") : "Not set yet"}
          </p>
        </div>
        <div className="card">
          <h3>Team</h3>
          <p className="muted small">{team?.length ?? 1} {team?.length === 1 ? "person" : "people"}</p>
        </div>
      </div>
    </div>
  );
}
