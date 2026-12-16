import type { Metadata } from "next";
import Link from "next/link";
import { GoogleButton } from "../GoogleButton";
import { LoginForm } from "./LoginForm";
import { safeNext } from "@/lib/auth";

export const metadata: Metadata = { title: "Log in" };

const ERRORS: Record<string, string> = {
  google: "Google sign-in did not work. Please try again.",
  callback: "That sign-in link is invalid or expired. Please try again.",
  not_configured: "Sign-in is not set up yet.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const error = typeof sp.error === "string" ? ERRORS[sp.error] : undefined;
  return (
    <div className="card stack">
      <h1>Log in</h1>
      {error && <p className="notice error" role="alert">{error}</p>}
      <GoogleButton next={next} />
      <div className="divider">or with email</div>
      <LoginForm next={next} />
      <p className="small muted">
        <Link href="/forgot-password">Forgot password?</Link> · New here?{" "}
        <Link href={`/signup?next=${encodeURIComponent(next)}`}>Create an account</Link>
      </p>
    </div>
  );
}
