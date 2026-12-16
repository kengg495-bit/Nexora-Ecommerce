import type { Metadata } from "next";
import Link from "next/link";
import { GoogleButton } from "../GoogleButton";
import { SignupForm } from "./SignupForm";
import { safeNext } from "@/lib/auth";

export const metadata: Metadata = { title: "Create your account" };

export default async function SignupPage({ searchParams }: PageProps<"/signup">) {
  const next = safeNext((await searchParams).next, "/onboarding");
  return (
    <div className="card stack">
      <h1>Create your account</h1>
      <p className="muted">Free for 14 days. No card needed.</p>
      <GoogleButton next={next} label="Sign up with Google" />
      <div className="divider">or with email</div>
      <SignupForm next={next} />
      <p className="small muted">
        Already have an account? <Link href={`/login?next=${encodeURIComponent(next)}`}>Log in</Link>
      </p>
    </div>
  );
}
