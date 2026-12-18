"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/components/FormMessage";
import { requireMembership, type Job, type Role } from "@/lib/auth";
import { siteOrigin } from "@/lib/site";

const INVITABLE: Role[] = ["admin", "finance", "staff", "viewer", "partner"];

/** "staff:encoder" -> role staff, job encoder; "finance" -> role finance, no job. */
function readRole(value: FormDataEntryValue | null): { role: Role; job: Job | null } {
  const [role, job] = String(value ?? "").split(":");
  return { role: role as Role, job: role === "staff" && (job === "encoder" || job === "creative") ? job : null };
}

export type InviteState = { error?: string; message?: string; link?: string } | undefined;

async function ownerOnly(businessId: string) {
  const ctx = await requireMembership(businessId);
  if (ctx.role !== "owner") throw new Error("Only the owner can manage the team.");
  return ctx;
}

export async function createInvite(_prev: InviteState, formData: FormData): Promise<InviteState> {
  const businessId = String(formData.get("business_id"));
  const { supabase } = await ownerOnly(businessId);
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const { role, job } = readRole(formData.get("role"));
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Enter a valid email." };
  if (!INVITABLE.includes(role)) return { error: "Pick a role." };

  const { data, error } = await supabase
    .from("business_invites")
    .insert({ business_id: businessId, email, role, job })
    .select("token")
    .single();
  if (error) {
    if (error.code === "23505") return { error: "That email already has an open invite. Cancel it first to send a new one." };
    return { error: "Could not create the invite. Please try again." };
  }
  revalidatePath(`/b/${businessId}/team`);
  return {
    message: `Invite ready for ${email}. Send them this link. It works for 7 days and only for that email.`,
    link: `${await siteOrigin()}/invite/${data.token}`,
  };
}

export async function cancelInvite(_prev: FormState, formData: FormData): Promise<FormState> {
  const businessId = String(formData.get("business_id"));
  const { supabase } = await ownerOnly(businessId);
  const { error } = await supabase
    .from("business_invites")
    .delete()
    .eq("id", String(formData.get("invite_id")))
    .eq("business_id", businessId);
  if (error) return { error: "Could not cancel." };
  revalidatePath(`/b/${businessId}/team`);
  return { message: "Cancelled." };
}

function ownerRuleMessage(message: string) {
  return message.includes("at least one owner")
    ? "A business needs at least one owner. Make someone else owner first."
    : "Could not save. Please try again.";
}

export async function changeRole(_prev: FormState, formData: FormData): Promise<FormState> {
  const businessId = String(formData.get("business_id"));
  const { supabase } = await ownerOnly(businessId);
  const { role, job } = readRole(formData.get("role"));
  if (![...INVITABLE, "owner"].includes(role)) return { error: "Pick a role." };
  const { error } = await supabase
    .from("business_members")
    .update({ role, job })
    .eq("business_id", businessId)
    .eq("user_id", String(formData.get("user_id")));
  if (error) return { error: ownerRuleMessage(error.message) };
  revalidatePath(`/b/${businessId}`, "layout");
  return { message: "Saved." };
}

export async function removeMember(_prev: FormState, formData: FormData): Promise<FormState> {
  const businessId = String(formData.get("business_id"));
  const { supabase } = await ownerOnly(businessId);
  const { error } = await supabase
    .from("business_members")
    .delete()
    .eq("business_id", businessId)
    .eq("user_id", String(formData.get("user_id")));
  if (error) return { error: ownerRuleMessage(error.message) };
  revalidatePath(`/b/${businessId}/team`);
  return { message: "Removed." };
}
