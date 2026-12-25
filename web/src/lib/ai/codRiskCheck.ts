import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AgentMode } from "@/lib/ai/agents";
import { agentMode } from "@/lib/ai/runner";
import { confirmMessage, isCollectOnDelivery, median, scoreCodRisk, type RiskResult } from "@/lib/orders/codRisk";
import { normalizePhone, type Draft } from "@/lib/encode";
import { formatPeso, parseMoney } from "@/lib/money";

// COD Risk Check, server side: reads the facts from the database (as the signed-in user, so row
// security still applies) and scores the order with the rules in lib/orders/codRisk.ts. No paid AI is used.

const RTS = ["refused", "failed_delivery", "unclaimed", "returned_to_seller"];
const OPEN = ["pending", "confirmed", "shipped"];

export type CodRisk = RiskResult & { message: string; collectCentavos: number; mode: AgentMode };

const money = (s: string) => {
  try {
    return parseMoney(s) ?? 0;
  } catch {
    return 0;
  }
};

/** The amount the courier collects for this draft, in centavos. */
export function draftCollect(d: Draft) {
  const items = d.items.reduce((s, i) => s + money(i.price) * (Number(i.qty) || 0), 0);
  return Math.max(0, items - money(d.discount) + money(d.shipping_fee));
}

/**
 * Scores a COD or COP draft. Returns null when the helper is switched off, the order is prepaid,
 * or there is no phone number to look up yet.
 */
export async function assessCodRisk(supabase: SupabaseClient, businessId: string, shop: string, d: Draft): Promise<CodRisk | null> {
  const phone = normalizePhone(String(d.customer_phone ?? ""));
  if (!isCollectOnDelivery(d.payment) || !phone) return null;
  const mode = await agentMode(supabase, businessId, "cod_risk");
  if (mode === "off") return null;

  const [{ data: past }, { data: recent }] = await Promise.all([
    supabase.from("orders").select("status").eq("business_id", businessId).eq("customer_phone", phone).limit(500),
    supabase
      .from("orders")
      .select("collect_amount_centavos")
      .eq("business_id", businessId)
      .in("payment_method", ["cod", "cop"])
      .eq("status", "delivered")
      .order("order_date", { ascending: false })
      .limit(200),
  ]);
  const statuses = (past ?? []).map((o) => String(o.status));
  const history = {
    delivered: statuses.filter((s) => s === "delivered").length,
    rts: statuses.filter((s) => RTS.includes(s)).length,
    open: statuses.filter((s) => OPEN.includes(s)).length,
  };
  const collectCentavos = draftCollect(d);
  const risk = scoreCodRisk({
    payment: d.payment,
    phone,
    address: String(d.address ?? ""),
    city: String(d.city ?? ""),
    province: String(d.province ?? ""),
    collectCentavos,
    history,
    typicalCollectCentavos: median((recent ?? []).map((o) => Number(o.collect_amount_centavos))),
  });
  const items = d.items
    .filter((i) => String(i.product ?? "").trim())
    .map((i) => `${Number(i.qty) || 1} ${String(i.product).trim()}`)
    .join(", ");
  const message = confirmMessage({ name: String(d.customer_name ?? ""), shop, items: items || "ang order", amount: formatPeso(collectCentavos), city: String(d.city ?? "") });
  return { ...risk, message, collectCentavos, mode };
}
