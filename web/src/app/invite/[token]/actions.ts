"use server";

import { redirect } from "next/navigation";
import type { FormState } from "@/components/FormMessage";
import { requireUser } from "@/lib/auth";

export async function acceptInvite(_prev: FormState, formData: FormData): Promise<FormState> {
  const token = String(formData.get("token") ?? "");
  const { supabase } = await requireUser(`/invite/${token}`);
  const { data, error } = await supabase.rpc("accept_invite", { p_token: token });
  if (error || !data) return { error: error?.message ?? "Could not join. Please try again." };
  redirect(`/b/${data}`);
}
