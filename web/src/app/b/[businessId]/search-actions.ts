"use server";

import { requireMembership } from "@/lib/auth";
import { cleanQuery } from "@/lib/search";

export type SearchHit = { kind: "order" | "product"; href: string; title: string; detail: string };

/** Orders (number, buyer, tracking) and products (name, SKU) for the Ctrl K search. Row rules (RLS) still apply. */
export async function searchBusiness(businessId: string, raw: string): Promise<SearchHit[]> {
  const q = cleanQuery(String(raw ?? ""));
  if (q.length < 2) return [];
  const { supabase, role, job, business } = await requireMembership(businessId);
  const base = `/b/${business.id}`;
  const creative = role === "staff" && job === "creative";
  const like = `%${q}%`;

  const [orders, products] = await Promise.all([
    creative
      ? Promise.resolve({ data: [] as { external_ref: string | null; customer_name: string | null; tracking_number: string | null; status: string; order_date: string }[] })
      : supabase
          .from("orders")
          .select("external_ref, customer_name, tracking_number, status, order_date")
          .eq("business_id", business.id)
          .or(`external_ref.ilike.${like},customer_name.ilike.${like},tracking_number.ilike.${like}`)
          .order("order_date", { ascending: false })
          .limit(6),
    supabase
      .from("products")
      .select("id, name, sku")
      .eq("business_id", business.id)
      .or(`name.ilike.${like},sku.ilike.${like}`)
      .order("name")
      .limit(5),
  ]);

  const hits: SearchHit[] = [];
  for (const o of orders.data ?? []) {
    const ref = o.external_ref ?? o.tracking_number ?? "";
    hits.push({
      kind: "order",
      href: `${base}/orders?q=${encodeURIComponent(ref)}`,
      title: o.external_ref ? `Order ${o.external_ref}` : `Tracking ${o.tracking_number}`,
      detail: [o.customer_name, o.tracking_number, o.status.replace(/_/g, " "), o.order_date].filter(Boolean).join(" · "),
    });
  }
  for (const p of products.data ?? []) {
    hits.push({ kind: "product", href: `${base}/products#p-${p.id}`, title: p.name, detail: p.sku ? `Product · ${p.sku}` : "Product" });
  }
  return hits;
}
