"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/components/FormMessage";
import { requireMembership, SETS_COSTS } from "@/lib/auth";
import { parseDate } from "@/lib/imports/imports";
import { pesoInputToCentavos } from "@/lib/money";

const EXPENSE_CATEGORIES = ["packaging", "salaries", "rent", "software", "utilities", "transport", "other"];
const PLATFORMS = ["meta", "tiktok", "google", "shopee", "lazada", "other"];

function amountAndDate(formData: FormData): { amount: number; date: string } | { error: string } {
  let amount: number;
  try {
    amount = pesoInputToCentavos(formData.get("amount"));
  } catch {
    return { error: "Type the amount like 1299.50" };
  }
  if (amount <= 0) return { error: "Enter an amount above zero." };
  const date = parseDate(formData.get("date"));
  if (!date) return { error: "Pick a date." };
  return { amount, date };
}

export async function addExpense(_prev: FormState, formData: FormData): Promise<FormState> {
  const businessId = String(formData.get("business_id"));
  const { supabase, role } = await requireMembership(businessId);
  if (role === "viewer" || role === "partner") return { error: "Your role can view this page but not change it." };
  const v = amountAndDate(formData);
  if ("error" in v) return v;
  const category = String(formData.get("category"));
  const { error } = await supabase.from("expenses").insert({
    business_id: businessId,
    expense_date: v.date,
    category: EXPENSE_CATEGORIES.includes(category) ? category : "other",
    description: String(formData.get("description") ?? "").trim().slice(0, 200) || null,
    amount_centavos: v.amount,
    data_confidence: formData.get("receipt") ? "verified" : "estimated",
    receipt_ref: formData.get("receipt") ? "receipt kept" : null,
  });
  if (error) return { error: "Could not save." };
  revalidatePath(`/b/${businessId}`, "layout");
  return { message: "Expense added." };
}

export async function addAdSpend(_prev: FormState, formData: FormData): Promise<FormState> {
  const businessId = String(formData.get("business_id"));
  const { supabase, role } = await requireMembership(businessId);
  if (!SETS_COSTS.includes(role)) return { error: "Only the owner, an admin or finance can add ad spend." };
  const v = amountAndDate(formData);
  if ("error" in v) return v;
  const platform = String(formData.get("platform"));
  const { error } = await supabase.from("ad_spend").insert({
    business_id: businessId,
    spend_date: v.date,
    platform: PLATFORMS.includes(platform) ? platform : "other",
    campaign_name: String(formData.get("campaign") ?? "").trim().slice(0, 200) || null,
    amount_centavos: v.amount,
    data_confidence: "estimated",
    source: "typed in",
  });
  if (error) return { error: "Could not save." };
  revalidatePath(`/b/${businessId}`, "layout");
  return { message: "Ad spend added." };
}

export async function deleteCost(_prev: FormState, formData: FormData): Promise<FormState> {
  const businessId = String(formData.get("business_id"));
  const { supabase, role } = await requireMembership(businessId);
  if (role !== "owner" && role !== "admin") return { error: "Only the owner or an admin can delete." };
  const table = formData.get("table") === "ad_spend" ? "ad_spend" : "expenses";
  const { error } = await supabase.from(table).delete().eq("id", String(formData.get("id"))).eq("business_id", businessId);
  if (error) return { error: "Could not delete." };
  revalidatePath(`/b/${businessId}`, "layout");
  return { message: "Deleted." };
}
