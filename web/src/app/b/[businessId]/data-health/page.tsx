import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireMembership, SEES_MONEY, SETS_COSTS } from "@/lib/auth";
import { ADS_DAYS, checkHealth, EXAMPLES, healthSummary, STALE_ORDER_DAYS, type Found, type HealthCheck } from "@/lib/dataHealth";
import { manilaDaysAgo } from "@/lib/period";
import { OPEN_STATUSES } from "@/lib/orderFlow";

export const metadata: Metadata = { title: "Data health" };

const ADS_READ = 1000; // the most rows Supabase returns in one read

const PILL: Record<HealthCheck["state"], { label: string; cls: string }> = {
  fix: { label: "Fix this", cls: "pill warn" },
  unknown: { label: "Not checked", cls: "pill" },
  ok: { label: "OK", cls: "pill good" },
};

/** A failed read becomes null, so the page says "not checked" instead of "OK". */
function found<T>(r: { data: unknown; count: number | null; error: unknown }, name: (row: T) => string): Found {
  if (r.error || r.count === null) return null;
  return { count: r.count, examples: ((r.data ?? []) as T[]).slice(0, EXAMPLES).map(name) };
}

export default async function DataHealthPage({ params }: PageProps<"/b/[businessId]/data-health">) {
  const { businessId } = await params;
  const { supabase, role, business } = await requireMembership(businessId);
  const base = `/b/${business.id}`;
  if (!SEES_MONEY.includes(role)) redirect(base); // it names products with no cost and adds up ad spend

  const [noCost, stale, ads, notCounted, anyProduct, anyOrder] = await Promise.all([
    supabase.rpc("products_with_costs", { p_business_id: business.id }, { count: "exact" })
      .eq("is_active", true).eq("unit_cost_centavos", 0).order("units_30d", { ascending: false }).order("name").limit(EXAMPLES),
    supabase.from("orders").select("external_ref, order_date", { count: "exact" })
      .eq("business_id", business.id).in("status", [...OPEN_STATUSES]).lt("order_date", manilaDaysAgo(STALE_ORDER_DAYS))
      .order("order_date").limit(EXAMPLES),
    supabase.from("ad_spend").select("spend_date, platform, amount_centavos", { count: "exact" })
      .eq("business_id", business.id).is("campaign_name", null).gte("spend_date", manilaDaysAgo(ADS_DAYS))
      .order("spend_date", { ascending: false }).limit(ADS_READ),
    supabase.from("products").select("name", { count: "exact" })
      .eq("business_id", business.id).eq("is_active", true).eq("stock_tracked", false).order("name").limit(EXAMPLES),
    supabase.from("products").select("id").eq("business_id", business.id).limit(1),
    supabase.from("orders").select("id").eq("business_id", business.id).limit(1),
  ]);

  const adsFound = found<{ spend_date: string; platform: string }>(ads, (a) => `${a.spend_date} · ${a.platform}`);
  const adRows = (ads.data ?? []) as { amount_centavos: number }[];
  const checks = checkHealth({
    noCost: found<{ name: string }>(noCost, (p) => p.name),
    staleOrders: found<{ external_ref: string | null; order_date: string }>(stale, (o) => `${o.external_ref ?? "No order number"} · ${o.order_date}`),
    adsNoCampaign: adsFound && {
      ...adsFound,
      centavos: adRows.reduce((t, a) => t + Number(a.amount_centavos), 0),
      capped: adsFound.count > adRows.length,
    },
    notCounted: found<{ name: string }>(notCounted, (p) => p.name),
  });
  // Nothing uploaded yet is not the same as clean data.
  const empty = !anyProduct.error && !anyOrder.error && !anyProduct.data?.length && !anyOrder.data?.length;
  const summary = healthSummary(checks);

  return (
    <div className="stack">
      <div>
        <h1>Data health</h1>
        <p className="muted">What is missing in your records, and what to fix first. Profit and advice are only as good as this data.</p>
      </div>

      {empty ? (
        <div className="card stack">
          <p>There is nothing to check yet. Upload your products and orders first.</p>
          {SETS_COSTS.includes(role) && <div className="row"><Link className="btn pri" href={`${base}/import`}>Upload files</Link></div>}
        </div>
      ) : (
        <>
          <p className={`notice ${summary.tone === "good" ? "ok" : "warn"}`} role="status">{summary.text}</p>
          {!SETS_COSTS.includes(role) && <p className="small muted">Your role can look at these but not change them. Ask the owner, an admin or finance.</p>}
          {checks.map((c, n) => (
            <section key={c.key} className="card stack" data-check={c.key} data-state={c.state}>
              <div className="row between">
                <h2 style={{ margin: 0 }}>{c.title}</h2>
                <span className={PILL[c.state].cls}>{PILL[c.state].label}</span>
              </div>
              <p className="muted" style={{ margin: 0 }}>{c.detail}</p>
              {c.fix && <p style={{ margin: 0 }}><b>How to fix:</b> {c.fix}</p>}
              {c.examples.length > 0 && <p className="small muted" style={{ margin: 0 }}>For example: {c.examples.join(", ")}</p>}
              {c.state === "fix" && (
                <div className="row"><Link className={n === 0 ? "btn small pri" : "btn small"} href={`${base}${c.href}`}>{c.cta}</Link></div>
              )}
            </section>
          ))}
        </>
      )}

      <p className="small muted">Counted with plain rules, no AI. Verity only reads here; nothing is changed for you.</p>
    </div>
  );
}
