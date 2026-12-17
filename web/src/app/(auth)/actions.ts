"use server";

import { redirect } from "next/navigation";
import type { FormState } from "@/components/FormMessage";
import { safeNext } from "@/lib/auth";
import { isConfigured } from "@/lib/env";
import { siteOrigin } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";

const NOT_SET_UP: FormState = { error: "Sign-in is not set up yet. Add the Supabase keys first (see web/README.md)." };

function text(formData: FormData, key: string) {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}

export async function signInWithPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!isConfigured) return NOT_SET_UP;
  const email = text(formData, "email");
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.code === "email_not_confirmed") return { error: "Please confirm your email first. Check your inbox." };
    return { error: "Wrong email or password." };
  }
  redirect(safeNext(formData.get("next")));
}

export async function signUpWithPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!isConfigured) return NOT_SET_UP;
  const fullName = text(formData, "full_name");
  const email = text(formData, "email");
  const password = String(formData.get("password") ?? "");
  const next = safeNext(formData.get("next"), "/onboarding");
  if (!fullName) return { error: "Enter your name." };
  if (!email) return { error: "Enter your email." };
  if (password.length < 8) return { error: "Use at least 8 characters for your password." };
  if (!formData.get("agree")) return { error: "Please agree to the Terms and Privacy Policy." };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName },
      emailRedirectTo: `${await siteOrigin()}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) {
    if (error.code === "user_already_exists") return { error: "That email already has an account. Log in instead." };
    if (error.code === "weak_password") return { error: "That password is too easy to guess. Try a longer one." };
    if (error.code === "over_email_send_rate_limit")
      return { error: "Too many sign-up emails were sent in the last hour. Please try again later." };
    return { error: error.message };
  }
  // If email confirmation is off, Supabase signs the user in right away.
  if (data.session) redirect(next);
  return { message: `We sent a confirmation link to ${email}. Open it to finish signing up.` };
}

export async function signInWithGoogle(formData: FormData) {
  if (!isConfigured) redirect("/login?error=not_configured");
  const next = safeNext(formData.get("next"));
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${await siteOrigin()}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error || !data.url) redirect("/login?error=google");
  redirect(data.url);
}

export async function sendPasswordReset(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!isConfigured) return NOT_SET_UP;
  const email = text(formData, "email");
  if (!email) return { error: "Enter your email." };
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${await siteOrigin()}/auth/callback?next=/account/password`,
  });
  // Same answer whether or not the account exists, so emails cannot be checked here.
  return { message: "If that email has an account, a reset link is on its way." };
}

export async function updatePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!isConfigured) return NOT_SET_UP;
  const password = String(formData.get("password") ?? "");
  if (password.length < 8) return { error: "Use at least 8 characters." };
  if (password !== String(formData.get("confirm") ?? "")) return { error: "The two passwords do not match." };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };
  return { message: "Password changed." };
}

export async function signOut() {
  if (isConfigured) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/login");
}
