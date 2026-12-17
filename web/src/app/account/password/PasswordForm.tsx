"use client";

import Link from "next/link";
import { useActionState } from "react";
import { updatePassword } from "@/app/(auth)/actions";
import { FormMessage } from "@/components/FormMessage";
import { SubmitButton } from "@/components/SubmitButton";

export function PasswordForm() {
  const [state, action] = useActionState(updatePassword, undefined);
  if (state?.message) {
    return (
      <>
        <FormMessage state={state} />
        <Link className="btn pri block" href="/businesses">Continue</Link>
      </>
    );
  }
  return (
    <form action={action} className="stack">
      <div className="field">
        <label htmlFor="password">New password</label>
        <input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
      </div>
      <div className="field">
        <label htmlFor="confirm">Type it again</label>
        <input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={8} required />
      </div>
      <FormMessage state={state} />
      <SubmitButton pendingText="Saving…">Save password</SubmitButton>
    </form>
  );
}
