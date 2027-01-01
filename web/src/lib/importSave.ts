// Saves an upload: records it, sends the clean rows to the database in chunks and closes the record.
// Shared by the upload wizard and the sample shop. Server only. Callers check the person's role first.

import type { requireMembership } from "@/lib/auth";
import { cleanCampaign } from "@/lib/adsAnalyst.ts";
import { buildRows, type ImportKind, type ImportOptions, type Mapping, type RowError } from "@/lib/imports.ts";

type Db = Awaited<ReturnType<typeof requireMembership>>["supabase"];
const CHUNK = 1_000;

export type SaveResult =
  | { ok: false; error: string }
  | { ok: true; importId: string; kind: ImportKind; totalRows: number; summary: Record<string, number>; errors: RowError[] };

export async function saveImport(
  supabase: Db,
  input: {
    businessId: string;
    kind: ImportKind;
    fileName: string;
    headerKey: string;
    columns: string[];
    rows: unknown[][];
    mapping: Mapping;
    options: ImportOptions;
    sample?: boolean; // sample shop: marked so it can be removed, and its column matching is not remembered
  },
): Promise<SaveResult> {
  // 1. Read and check every cell (dates, pesos, statuses) on the server.
  const built = buildRows(input.kind, input.columns, input.rows, input.mapping, input.options);
  const source =
    input.kind === "settlement"
      ? (input.options.source || "Courier report").slice(0, 120)
      : input.kind === "ad_spend"
        ? `${input.options.platform ?? "ads"} export`
        : (input.options.source ?? "other");

  // 2. Remember the mapping for next time.
  if (!input.sample) {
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
  }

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
      ...(input.sample ? { is_sample: true } : {}),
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
    // The campaign tags of these orders. The orders are saved even when a tag is not.
    const tags = input.kind === "orders" && !error
      ? chunk.filter((r) => cleanCampaign(r.campaign)).map((r) => ({ row: r.row, ref: r.ref, campaign: r.campaign })) : [];
    if (tags.length) {
      const { error: tagError } = await supabase.rpc("tag_orders", { p_business_id: input.businessId, p_rows: tags });
      if (tagError) errors.push({ row: Number(tags[0].row), message: `The orders are saved, but the campaign tags of ${tags.length} rows are not. Upload the file again to add them.` });
    }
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

  if (failed) return { ok: false, error: `The upload stopped: ${failed}` };
  return { ok: true, importId: imp.id, kind: input.kind, totalRows: input.rows.length, summary, errors: errors.slice(0, 500) };
}
