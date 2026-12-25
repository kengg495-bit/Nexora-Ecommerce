"use server";

import { revalidatePath } from "next/cache";
import { requireMembership } from "@/lib/auth";
import { KINDS, type ImportKind, type ImportOptions, type Mapping } from "@/lib/imports/imports";
import { saveImport, type SaveResult } from "@/lib/imports/importSave";

const MAX_ROWS = 20_000;

export type ImportResult = SaveResult;

/** The mapping used last time for a file with the same columns, if any. */
export async function loadSavedMapping(businessId: string, kind: ImportKind, key: string): Promise<Mapping | null> {
  const { supabase } = await requireMembership(businessId);
  const { data } = await supabase
    .from("import_mappings")
    .select("mapping")
    .eq("business_id", businessId)
    .eq("kind", kind)
    .eq("header_key", key)
    .maybeSingle();
  return (data?.mapping as Mapping | undefined) ?? null;
}

export async function runImport(input: {
  businessId: string;
  kind: ImportKind;
  fileName: string;
  headerKey: string;
  columns: string[];
  rows: unknown[][];
  mapping: Mapping;
  options: ImportOptions;
}): Promise<ImportResult> {
  const { supabase, role } = await requireMembership(input.businessId);
  if (!KINDS[input.kind]) return { ok: false, error: "Unknown file type." };
  if (role === "viewer" || role === "partner") return { ok: false, error: "Your role can read reports but not upload files." };
  if (input.kind === "ad_spend" && role !== "owner" && role !== "admin") return { ok: false, error: "Only the owner or an admin can upload ad spend." };
  if (!Array.isArray(input.rows) || input.rows.length === 0) return { ok: false, error: "The file has no rows." };
  if (input.rows.length > MAX_ROWS) return { ok: false, error: `Up to ${MAX_ROWS.toLocaleString()} rows per upload. Split the file.` };
  for (const f of KINDS[input.kind].fields) {
    if (f.required && !input.mapping.fields[f.key]) return { ok: false, error: `Choose the column for "${f.label}".` };
  }

  const res = await saveImport(supabase, { ...input, sample: false }); // only the sample shop marks uploads as sample
  revalidatePath(`/b/${input.businessId}`, "layout");
  return res;
}
