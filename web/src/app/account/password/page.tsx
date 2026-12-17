import type { Metadata } from "next";
import { PasswordForm } from "./PasswordForm";
import { Logo } from "@/components/Logo";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Change password" };

export default async function PasswordPage() {
  const { user } = await requireUser("/account/password");
  return (
    <div className="narrow stack">
      <div style={{ textAlign: "center" }}>
        <Logo href="/businesses" />
      </div>
      <div className="card stack">
        <h1>Set a new password</h1>
        <p className="muted small">For {user.email}</p>
        <PasswordForm />
      </div>
    </div>
  );
}
