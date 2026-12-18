"use server";

import { revalidatePath } from "next/cache";
import { requireMembership } from "@/lib/auth";
import { buildRows, KINDS, type ImportKind, type ImportOptions, type Mapping, type RowError } from "@/lib/imports.ts";

const MAX_ROWS = 20_000;
const CHUNK = 1_000;

export type ImportResult =
  | { ok: false; error: string }
  | {
      ok: true;
      importId: string;
      kind: ImportKind;
      totalRows: number;
      summary: Record<string, number>;
      errors: RowError[];
    };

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

  // 1. Read and check every cell (dates, pesos, statuses) on the server.
  const built = buildRows(input.kind, input.columns, input.rows, input.mapping, input.options);
  const source =
    input.kind === "settlement"
      ? (input.options.source || "Courier report").slice(0, 120)
      : input.kind === "ad_spend"
        ? `${input.options.platform ?? "ads"} export`
        : (input.options.source ?? "other");

  // 2. Remember the mapping for next time.
  await supabase.from("import_mappings").upsert(
    {
      business_id: input.businessId,
      kind: input.kind,
      header_key: input.headerKey.slice(0, 2000),
      source_label: source,
      mapping: input.mapping,
    },
    { onConflict: "business_id,kind,header_key" },
  );

  // 3. Record the upload.
  const { data: imp, error: impError } = await supabase
    .from("data_imports")
    .insert({
      business_id: input.businessId,
      kind: input.kind,
      file_name: input.fileName.slice(0, 200) || "upload.csv",
      source_label: source,
      status: "processing",
      row_count: input.rows.length,
    })
    .select("id")
    .single();
  if (impError || !imp) return { ok: false, error: "Could not start the upload. Please try again." };

  // 4. Save in chunks. Order lines of the same order stay in the same chunk.
  const summary: Record<string, number> = {};
  const errors: RowError[] = [...built.errors];
  const add = (r: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(r)) if (typeof v === "number") summary[k] = (summary[k] ?? 0) + v;
    if (Array.isArray(r.errors)) errors.push(...(r.errors as RowError[]));
  };
  const rows = built.rows;
  if (input.kind === "orders") rows.sort((a, b) => String(a.ref).localeCompare(String(b.ref)) || Number(a.row) - Number(b.row));
  let failed: string | null = null;
  for (let start = 0; start < rows.length && !failed; ) {
    let end = Math.min(start + CHUNK, rows.length);
    if (input.kind === "orders") while (end < rows.length && rows[end].ref === rows[end - 1].ref) end++;
    const chunk = rows.slice(start, end);
    const call =
      input.kind === "orders"
        ? supabase.rpc("import_orders", { p_business_id: input.businessId, p_import_id: imp.id, p_rows: chunk })
        : input.kind === "settlement"
          ? supabase.rpc("apply_settlement_report", { p_business_id: input.businessId, p_import_id: imp.id, p_source: source, p_rows: chunk })
          : input.kind === "products"
            ? supabase.rpc("import_products", { p_business_id: input.businessId, p_rows: chunk })
            : supabase.rpc("import_ad_spend", { p_business_id: input.businessId, p_import_id: imp.id, p_source: source, p_rows: chunk });
    const { data, error } = await call;
    if (error) failed = error.message;
    else add(data as Record<string, unknown>);
    start = end;
  }
  errors.sort((a, b) => a.row - b.row);

  // 5. Close the upload record.
  await supabase
    .from("data_imports")
    .update({
      status: failed ? "failed" : "completed",
      success_count: Math.max(0, input.rows.length - errors.length),
      error_count: errors.length,
      errors: errors.slice(0, 500),
      completed_at: new Date().toISOString(),
    })
    .eq("id", imp.id);

  revalidatePath(`/b/${input.businessId}`, "layout");
  if (failed) return { ok: false, error: `The upload stopped: ${failed}` };
  return { ok: true, importId: imp.id, kind: input.kind, totalRows: input.rows.length, summary, errors: errors.slice(0, 500) };
}
