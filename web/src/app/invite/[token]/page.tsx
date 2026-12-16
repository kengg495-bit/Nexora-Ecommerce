import type { Metadata } from "next";
import Link from "next/link";
import { AcceptInvite } from "./AcceptInvite";
import { AppTopbar } from "@/components/AppTopbar";
import { requireUser, ROLE_HELP, ROLE_LABEL, type Role } from "@/lib/auth";

export const metadata: Metadata = { title: "Join a team" };

export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const { supabase, user } = await requireUser(`/invite/${token}`);
  const { data } = await supabase.rpc("invite_preview", { p_token: token });
  const invite = (data ?? [])[0] as { business_name: string; role: Role; email: string; expired: boolean; accepted: boolean } | undefined;
  const wrongEmail = invite && invite.email.toLowerCase() !== (user.email ?? "").toLowerCase();

  return (
    <>
      <AppTopbar email={user.email} />
      <div className="narrow">
        <div className="card stack">
          {!invite ? (
            <>
              <h1>Invite not found</h1>
              <p className="muted">The link may be wrong. Ask the owner to send a new one.</p>
            </>
          ) : invite.accepted ? (
            <>
              <h1>Already used</h1>
              <p className="muted">This invite was already accepted.</p>
              <Link className="btn pri block" href="/businesses">Go to my businesses</Link>
            </>
          ) : invite.expired ? (
            <>
              <h1>Invite expired</h1>
              <p className="muted">Invites work for 7 days. Ask the owner of {invite.business_name} to send a new one.</p>
            </>
          ) : wrongEmail ? (
            <>
              <h1>Different email</h1>
              <p className="muted">
                This invite is for <b>{invite.email}</b>, but you are logged in as <b>{user.email}</b>. Log out and log in
                with the invited email.
              </p>
            </>
          ) : (
            <>
              <h1>Join {invite.business_name}</h1>
              <p>You were invited as <span className="pill brand">{ROLE_LABEL[invite.role]}</span></p>
              <p className="muted small">{ROLE_HELP[invite.role]}</p>
              <AcceptInvite token={token} />
            </>
          )}
        </div>
      </div>
    </>
  );
}
