import type { Metadata } from "next";
import { CancelInviteButton, InviteForm, MemberControls } from "./TeamForms";
import { JOB_HELP, JOB_LABEL, requireMembership, ROLE_HELP, ROLE_LABEL, type Job, type Role } from "@/lib/auth";

export const metadata: Metadata = { title: "Team" };

type Member = { user_id: string; full_name: string | null; email: string | null; avatar_url: string | null; role: Role; job: Job | null; joined_at: string };

export default async function TeamPage({ params }: PageProps<"/b/[businessId]/team">) {
  const { businessId } = await params;
  const { supabase, user, role, business } = await requireMembership(businessId);
  const isOwner = role === "owner";

  const { data: members } = await supabase.rpc("team_members", { p_business_id: business.id });
  const invites = isOwner
    ? (
        await supabase
          .from("business_invites")
          .select("id, email, role, job, expires_at")
          .eq("business_id", business.id)
          .is("accepted_at", null)
          .order("created_at", { ascending: false })
      ).data ?? []
    : [];

  return (
    <div className="stack">
      <h1>Team</h1>
      <p className="muted">Everyone sees only what their role allows. Every change is saved in the activity log.</p>

      {isOwner && <InviteForm businessId={business.id} />}

      <div className="card tablewrap">
        <h2>People</h2>
        <table>
          <thead>
            <tr><th>Name</th><th>Role</th>{isOwner && <th aria-label="Actions" />}</tr>
          </thead>
          <tbody>
            {((members ?? []) as Member[]).map((m) => (
              <tr key={m.user_id}>
                <td>
                  <div className="row">
                    {m.avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img className="avatar" src={m.avatar_url} alt="" referrerPolicy="no-referrer" />
                    ) : (
                      <span className="avatar" aria-hidden="true" />
                    )}
                    <div>
                      <div>{m.full_name || m.email}{m.user_id === user.id && <span className="muted"> (you)</span>}</div>
                      <div className="small muted">{m.email}</div>
                    </div>
                  </div>
                </td>
                <td>
                  <span className="pill brand" title={ROLE_HELP[m.role]}>{ROLE_LABEL[m.role]}</span>
                  {m.job && <span className="pill" title={JOB_HELP[m.job]} style={{ marginLeft: 6 }}>{JOB_LABEL[m.job]}</span>}
                </td>
                {isOwner && (
                  <td>
                    <MemberControls businessId={business.id} userId={m.user_id} role={m.role} job={m.job} isSelf={m.user_id === user.id} />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {isOwner && invites.length > 0 && (
        <div className="card tablewrap">
          <h2>Waiting to join</h2>
          <table>
            <thead><tr><th>Email</th><th>Role</th><th>Expires</th><th aria-label="Actions" /></tr></thead>
            <tbody>
              {invites.map((i) => {
                const expired = new Date(i.expires_at) < new Date();
                return (
                  <tr key={i.id}>
                    <td>{i.email}</td>
                    <td>{ROLE_LABEL[i.role as Role]}{i.job ? ` · ${JOB_LABEL[i.job as Job]}` : ""}</td>
                    <td className={expired ? "bad small" : "small muted"}>
                      {expired ? "Expired" : new Date(i.expires_at).toLocaleDateString("en-PH", { month: "short", day: "numeric" })}
                    </td>
                    <td><CancelInviteButton businessId={business.id} inviteId={i.id} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="card">
        <h2>What each role can do</h2>
        <table>
          <tbody>
            {(Object.keys(ROLE_LABEL) as Role[]).map((r) => (
              <tr key={r}><td style={{ width: 110 }}><b>{ROLE_LABEL[r]}</b></td><td className="muted">{ROLE_HELP[r]}</td></tr>
            ))}
            {(Object.keys(JOB_LABEL) as Job[]).map((j) => (
              <tr key={j}><td><b>Staff · {JOB_LABEL[j]}</b></td><td className="muted">{JOB_HELP[j]}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
