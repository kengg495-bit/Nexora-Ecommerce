"use server";

import Papa from "papaparse";
import { revalidatePath } from "next/cache";
import { requireMembership } from "@/lib/auth";
import { headerKey } from "@/lib/imports/imports";
import { saveImport } from "@/lib/imports/importSave";
import { siteOrigin } from "@/lib/site";
import { latestDate, SAMPLE_FILES, sampleMapping, sampleSkus, shiftDays, shiftRows } from "@/lib/imports/sampleShop";

type Result = { ok: true; message: string } | { ok: false; error: string };

const manilaToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });

/** The sample files are the same ones sellers download from /samples; read them from this site. */
async function readSample(file: string) {
  const res = await fetch(`${await siteOrigin()}/samples/${file}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`Could not read ${file}`);
  const parsed = Papa.parse<string[]>((await res.text()).trim(), { skipEmptyLines: true });
  const [cols, ...rows] = parsed.data;
  return { cols, rows };
}

async function canManage(businessId: string) {
  const m = await requireMembership(businessId);
  return m.role === "owner" || m.role === "admin" ? m : null;
}

export async function loadSampleShop(businessId: string): Promise<Result> {
  const m = await canManage(businessId);
  if (!m) return { ok: false, error: "Only the owner or an admin can load the sample shop." };
  const { supabase } = m;
  const { data: anyOrder } = await supabase.from("orders").select("id").eq("business_id", businessId).limit(1);
  if (anyOrder?.length) return { ok: false, error: "This business already has orders. The sample shop is only for an empty business." };

  try {
    const files = await Promise.all(SAMPLE_FILES.map(async (f) => ({ ...f, ...(await readSample(f.file)) })));
    const orders = files.find((f) => f.kind === "orders")!;
    const days = shiftDays(latestDate("orders", orders.cols, orders.rows) ?? manilaToday(), manilaToday());
    for (const f of files) {
      const rows = shiftRows(f.kind, f.cols, f.rows, days);
      const res = await saveImport(supabase, {
        businessId, kind: f.kind, fileName: f.file, headerKey: headerKey(f.cols), columns: f.cols, rows,
        mapping: sampleMapping(f.kind, f.cols, rows), options: f.options, sample: true,
      });
      if (!res.ok) throw new Error(res.error);
    }
  } catch {
    await removeSampleShop(businessId); // leave the business empty again, not half filled
    return { ok: false, error: "The sample shop could not be loaded. Please try again." };
  }
  revalidatePath(`/b/${businessId}`, "layout");
  return { ok: true, message: "Sample shop loaded." };
}

export async function removeSampleShop(businessId: string): Promise<Result> {
  const m = await canManage(businessId);
  if (!m) return { ok: false, error: "Only the owner or an admin can remove the sample data." };
  let skus: string[] = [];
  try {
    const p = await readSample("sample-products-costs.csv");
    skus = sampleSkus(p.cols, p.rows);
  } catch {
    // Without the list, sample products stay; orders and reports are still removed.
  }
  const { error } = await m.supabase.rpc("remove_sample_shop", { p_business_id: businessId, p_skus: skus });
  if (error) return { ok: false, error: "Could not remove the sample data. Please try again." };
  revalidatePath(`/b/${businessId}`, "layout");
  return { ok: true, message: "Sample data removed." };
}
