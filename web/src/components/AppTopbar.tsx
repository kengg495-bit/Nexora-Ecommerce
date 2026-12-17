import Link from "next/link";
import { Logo } from "./Logo";
import { signOut } from "@/app/(auth)/actions";

export function AppTopbar({ email }: { email?: string | null }) {
  return (
    <header className="topbar">
      <Logo href="/businesses" />
      <div className="row small">
        <span className="muted">{email}</span>
        <Link href="/account/password" className="muted">Password</Link>
        <form action={signOut}>
          <button className="btn small" type="submit">Log out</button>
        </form>
      </div>
    </header>
  );
}
