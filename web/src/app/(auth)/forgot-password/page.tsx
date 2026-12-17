"use client";

import Link from "next/link";
import { useActionState } from "react";
import { sendPasswordReset } from "../actions";
import { FormMessage } from "@/components/FormMessage";
import { SubmitButton } from "@/components/SubmitButton";

export default function ForgotPasswordPage() {
  const [state, action] = useActionState(sendPasswordReset, undefined);
  return (
    <div className="card stack">
      <h1>Reset your password</h1>
      <p className="muted">We will email you a link to set a new password.</p>
      <form action={action} className="stack">
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" autoComplete="email" required />
        </div>
        <FormMessage state={state} />
        <SubmitButton pendingText="Sending…">Send reset link</SubmitButton>
      </form>
      <p className="small muted">
        <Link href="/login">Back to log in</Link>
      </p>
    </div>
  );
}
