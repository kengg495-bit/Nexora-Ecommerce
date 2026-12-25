import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PrintButton } from "./PrintButton";
import { CAN_WRITE, requireMembership, SEES_MONEY } from "@/lib/auth";
import { buildAudit } from "@/lib/profit/audit";
import { formatPeso } from "@/lib/money";
import { RANGES, resolveRange, shortDate } from "@/lib/period";
import { recoveryTotals, type RecoveryCase } from "@/lib/profit/recovery";

export const metadata: Metadata = { title: "Profit Leak Audit" };

type Breakdown = {
  delivered_revenue_centavos: number;
  delivered_fees_centavos: number;
  delivered_profit_centavos: number;
  rts_loss_centavos: number;
  ad_spend_centavos: number;
  estimated_profit_centavos: number;
  products_missing_cost: number;
};
type Summary = {
  delivered_count: number;
  rts_count: number;
  rts_rate_bps: number | null;
  awaiting_settlement_centavos: number;
};
type ProductRow = { product_name: string; delivered_profit_centavos: number };

export default async function AuditPage({ params, searchParams }: PageProps<"/b/[businessId]/audit">) {
  const { businessId } = await params;
  const sp = await searchParams;
  const { supabase, role, business } = await requireMembership(businessId);
  const base = `/b/${business.id}`;
  if (!SEES_MONEY.includes(role)) redirect(base);
  const canWrite = CAN_WRITE.includes(role);

  const range = resolveRange(sp.range);
  const args = { p_business_id: business.id, p_from: range.from, p_to: range.to };
  const [{ data: bd, error: bdErr }, { data: sm, error: smErr }, { data: products }, cases, { data: report }] = await Promise.all([
    supabase.rpc("profit_breakdown", args).single<Breakdown>(),
    supabase.rpc("profit_summary", args).single<Summary>(),
    // Product profit from delivered orders only, so returns are not counted twice.
    supabase.rpc("audit_product_losses", args),
    // Open claims come from every report uploaded so far, not only this period.
    supabase.rpc("recovery_cases", { p_business_id: business.id }),
    supabase.from("data_imports").select("id").eq("business_id", business.id).eq("kind", "settlement").limit(1),
  ]);

  if (bdErr || smErr || !bd || !sm) {
    return (
      <div className="stack">
        <h1>Profit Leak Audit</h1>
        <p className="notice error" role="alert">Could not load your numbers right now. Refresh the page to try again.</p>
      </div>
    );
  }

  const b = bd as Breakdown;
  const s = sm as Summary;
  const toDo = recoveryTotals(cases.error ? [] : ((cases.data ?? []) as RecoveryCase[]));
  const audit = buildAudit({
    salesCentavos: Number(b.delivered_revenue_centavos),
    feesCentavos: Number(b.delivered_fees_centavos),
    adSpendCentavos: Number(b.ad_spend_centavos),
    deliveredProfitCentavos: Number(b.delivered_profit_centavos),
    estimatedProfitCentavos: Number(b.estimated_profit_centavos),
    hasPayoutReport: (report ?? []).length > 0,
    rtsLossCentavos: Number(b.rts_loss_centavos),
    rtsCount: Number(s.rts_count),
    finishedOrders: Number(s.delivered_count) + Number(s.rts_count),
    rtsRateBps: s.rts_rate_bps === null ? null : Number(s.rts_rate_bps),
    owedCentavos: Number(s.awaiting_settlement_centavos),
    productsMissingCost: Number(b.products_missing_cost),
    losers: ((products ?? []) as ProductRow[]).map((p) => ({ name: p.product_name, profitCentavos: Number(p.delivered_profit_centavos) })),
    toClaim: { count: toDo.toDoCount, centavos: toDo.toDoCentavos },
  });
  const period = `${shortDate(range.from)} – ${shortDate(range.to)}`;

  return (
    <div className="stack audit">
      <div className="row between">
        <div>
          <h1>Profit Leak Audit</h1>
          <p className="muted">{business.name} · {range.label} ({period})</p>
        </div>
        {!audit.empty && <PrintButton />}
      </div>

      <nav className="row noprint" aria-label="Period">
        {RANGES.map((r) => (
          <Link key={r.key} href={`${base}/audit?range=${r.key}`} className={`btn small${r.key === range.key ? " pri" : ""}`}
            aria-current={r.key === range.key ? "page" : undefined}>{r.label}</Link>
        ))}
      </nav>

      {audit.empty ? (
        <div className="card stack">
          <h2>No finished orders in this period yet</h2>
          <p className="muted">
            Upload last month&apos;s order export from Shopee, TikTok Shop or your own sheet, and the courier or platform
            payout report. The audit shows where your money leaks in a few seconds.
          </p>
          {canWrite && (
            <div className="row">
              <Link className="btn pri" href={`${base}/import`}>Upload files</Link>
              <a className="btn" href="/samples/sample-orders.csv" download>Download a sample file</a>
            </div>
          )}
        </div>
      ) : (
        <>
          <section className="section mint audit-found" aria-label="Total found">
            {audit.foundCentavos > 0 ? (
              <p>
                Verity found <b className="audit-total">{formatPeso(audit.foundCentavos, { whole: true })}</b> leaking
                from your business that you can act on.
              </p>
            ) : (
              <p>No leaks found in this period. Every product made money and nothing is waiting to be claimed. 🎉</p>
            )}
          </section>

          {audit.warnings.map((w) => (
            <p key={w} className="notice warn">{w}</p>
          ))}

          <div className="metrics">
            {audit.facts.map((f) => (
              <div key={f.label} className="metric">
                <div className="muted">{f.label}</div>
                <div className="value">{f.value}</div>
                <div className="small muted">{f.help}</div>
              </div>
            ))}
          </div>

          {audit.leaks.length > 0 && (
            <section className="section apricot">
              <div className="section-h"><h2>Where the money leaks</h2><span className="muted">biggest first</span></div>
              <ol className="leaks">
                {audit.leaks.map((l) => (
                  <li key={l.key}>
                    <div className="leak-amount bad">{formatPeso(l.centavos, { whole: true })}</div>
                    <div>
                      <div className="leak-title">
                        {l.title} <span className={`pill ${l.sure}`}>{l.sure === "verified" ? "Verified" : "Estimated"}</span>
                      </div>
                      <div className="small muted">{l.detail}</div>
                    </div>
                    <Link className="btn small noprint" href={`${base}${l.href}`}>{l.cta}</Link>
                  </li>
                ))}
              </ol>
            </section>
          )}

          <details className="small muted">
            <summary>How we count</summary>
            Losing products, returns and ads use your product costs and the estimate rules in Settings, so they are
            estimates. Money to claim comes from the courier and platform reports you uploaded, so it is verified.
            Claims include every open case so far, not only this period. Nothing is counted twice.
          </details>
        </>
      )}
    </div>
  );
}
