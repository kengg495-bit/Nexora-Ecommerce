import { HelpTip } from "../HelpTip";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireMembership, SEES_MONEY, SETS_COSTS } from "@/lib/auth";
import { formatBps, formatPeso } from "@/lib/money";
import { RANGES, resolveRange } from "@/lib/period";
import {
  DEFAULT_MARGIN_BPS, guardRows, MARGIN_CHOICES, MIN_FINISHED_FOR_OWN_RTS, shopCosts,
  type GuardProductIn, type GuardRow, type GuardStatus,
} from "@/lib/profit/profitGuard";

export const metadata: Metadata = { title: "Profit Guard" };

type ByProduct = Omit<GuardProductIn, "price_centavos" | "cost_centavos">;
type Priced = { id: string; selling_price_centavos: number; unit_cost_centavos: number };

const STATUS: Record<GuardStatus, { label: string; pill: string }> = {
  losing: { label: "Losing money", pill: " bad" },
  thin: { label: "Below target", pill: " warn" },
  no_cost: { label: "No cost yet", pill: "" },
  ok: { label: "On target", pill: " good" },
};

export default async function ProfitGuardPage({ params, searchParams }: PageProps<"/b/[businessId]/profit-guard">) {
  const { businessId } = await params;
  const sp = await searchParams;
  const { supabase, role, business } = await requireMembership(businessId);
  const base = `/b/${business.id}`;
  if (!SEES_MONEY.includes(role)) redirect(base);
  const range = resolveRange(sp.range);
  const marginBps = MARGIN_CHOICES.find((m) => String(m / 100) === sp.margin) ?? DEFAULT_MARGIN_BPS;
  const href = (r: string, m: number) => `${base}/profit-guard?range=${r}&margin=${m / 100}`;

  const args = { p_business_id: business.id, p_from: range.from, p_to: range.to };
  const [{ data: byProduct, error }, { data: priced }, { data: b }, { data: s }] = await Promise.all([
    supabase.rpc("profit_by_product", args),
    supabase.rpc("products_with_costs", { p_business_id: business.id }),
    supabase.rpc("profit_breakdown", args).single<{
      delivered_revenue_centavos: number; delivered_shipping_centavos: number; delivered_fees_centavos: number;
    }>(),
    supabase.rpc("profit_summary", args).single<{ delivered_count: number; rts_rate_bps: number | null }>(),
  ]);
  if (error) throw new Error(error.message);

  const prices = new Map(((priced ?? []) as Priced[]).map((p) => [p.id, p]));
  const shop = shopCosts(
    b ?? { delivered_revenue_centavos: 0, delivered_shipping_centavos: 0, delivered_fees_centavos: 0 },
    s ?? { delivered_count: 0, rts_rate_bps: null },
    business.rts_fee_bps, business.collection_fee_bps,
  );
  const rows = guardRows(
    ((byProduct ?? []) as ByProduct[]).map((p) => {
      const pr = p.product_id ? prices.get(p.product_id) : undefined;
      return {
        ...p,
        price_centavos: pr ? Number(pr.selling_price_centavos) : null,
        cost_centavos: pr ? Number(pr.unit_cost_centavos) : null,
      };
    }),
    shop, marginBps,
  );
  const losing = rows.filter((r) => r.status === "losing");
  const lostTotal = losing.reduce((t, r) => t + r.profitCentavos, 0);
  const canEdit = SETS_COSTS.includes(role);

  return (
    <div className="stack">
      <div>
        <h1>Profit Guard</h1>
        <p className="muted">Which products lose money after fees, shipping and returns, and the price that keeps your target margin.</p>
      </div>
      <HelpTip page="profit-guard" />

      <nav className="row" aria-label="Period">
        {RANGES.map((r) => (
          <Link key={r.key} href={href(r.key, marginBps)} className={`btn small${r.key === range.key ? " pri" : ""}`}
            aria-current={r.key === range.key ? "page" : undefined}>{r.label}</Link>
        ))}
      </nav>
      <nav className="row" aria-label="Target margin">
        <span className="small muted">Target margin:</span>
        {MARGIN_CHOICES.map((m) => (
          <Link key={m} href={href(range.key, m)} className={`btn small${m === marginBps ? " pri" : ""}`}
            aria-current={m === marginBps ? "page" : undefined}>{m / 100}%</Link>
        ))}
      </nav>

      <p style={{ fontSize: 18 }}>
        {rows.length === 0 ? (
          <>No product sales in this period yet. <Link href={`${base}/import`}>Upload your orders</Link> to see this.</>
        ) : losing.length === 0 ? (
          <>{range.label}: no product lost money. 🎉</>
        ) : (
          <>
            {range.label}: <b className="bad">{losing.length} {losing.length === 1 ? "product" : "products"}</b> lost{" "}
            <b className="bad">{formatPeso(Math.abs(lostTotal), { whole: true })}</b>.{" "}
            {losing[0].perOrderCentavos < 0 && (
              <>You lose <b>{formatPeso(Math.abs(losing[0].perOrderCentavos))}</b> per order on {losing[0].name}.</>
            )}
          </>
        )}
      </p>

      {rows.length > 0 && (
        <section className="section apricot">
          <div className="section-h"><h2>Products</h2><span className="muted">{range.label}</span></div>
          <div className="section-body tablewrap">
            <table>
              <thead>
                <tr>
                  <th>Product</th><th>Orders</th><th style={{ textAlign: "right" }}>Per order</th><th>Margin</th><th>Returns</th>
                  <th style={{ textAlign: "right" }}>Price now</th><th style={{ textAlign: "right" }}>Break-even</th>
                  <th style={{ textAlign: "right" }}>Price for {marginBps / 100}%</th>
                </tr>
              </thead>
              <tbody>{rows.map((r) => <Row key={`${r.id}-${r.name}`} r={r} />)}</tbody>
            </table>
          </div>
        </section>
      )}

      <details className="small muted">
        <summary>How we count</summary>
        <p>
          <b>Per order</b> and <b>Margin</b> come from your orders in this period: delivered orders minus cost of goods,
          shipping, packaging and fees; returned parcels count as the shipping lost; orders still on the way count at your
          expected delivery rate. Margin is profit as a share of delivered sales.
        </p>
        <p>
          <b>Break-even</b> and the <b>suggested price</b> come from the product&apos;s own results in this period: the same
          units sold at a new price, where every extra peso is profit after fees ({formatBps(shop.feeBps)} of the price).
          So they always agree with the margin shown, even with several items per order and shared shipping.
        </p>
        <p>
          A price with <b>~</b> is an estimate for a product with no delivered sales yet: one unit per order, its cost, your
          shop&apos;s shipping and packaging of {formatPeso(shop.shippingPerOrderCentavos)} per order, return shipping
          {" "}{formatBps(shop.rtsFeeBps)} of the shipping, and the return rate (your shop&apos;s {formatBps(shop.shopRtsBps)} when
          the product has fewer than {MIN_FINISHED_FOR_OWN_RTS} finished orders).
        </p>
        <p>
          Prices never go below your cost plus fees. When today&apos;s price already reaches the target we say{" "}
          <b>Keep</b>: Profit Guard never tells you to cut a price. Suggested prices are rounded up to end in 9. Ad spend is not split per product, so leave room for it.
        </p>
      </details>

      {canEdit && (
        <p className="small muted">
          To change a price or cost, go to <Link href={`${base}/products`}>Products</Link>.
        </p>
      )}
    </div>
  );
}

function Row({ r }: { r: GuardRow }) {
  const st = STATUS[r.status];
  const est = r.priceBasis === "estimate" ? "~" : "";
  const raise = r.suggestedCentavos !== null && r.priceCentavos !== null && r.suggestedCentavos > r.priceCentavos;
  return (
    <tr>
      <td>{r.name} <span className={`pill${st.pill}`}>{st.label}</span></td>
      <td>{r.orders}</td>
      <td style={{ textAlign: "right", whiteSpace: "nowrap" }} className={r.perOrderCentavos < 0 ? "bad" : "good"}>
        {formatPeso(r.perOrderCentavos)}
      </td>
      <td>{r.marginBps === null ? "—" : formatBps(r.marginBps)}</td>
      <td title={r.rtsIsShop ? "Too few finished orders, so the shop-wide return rate is used" : undefined}>
        {formatBps(r.rtsBps)}{r.rtsIsShop ? "*" : ""}
      </td>
      <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>{r.priceCentavos === null ? "—" : formatPeso(r.priceCentavos)}</td>
      <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>{r.breakEvenCentavos === null ? "—" : `${est}${formatPeso(r.breakEvenCentavos)}`}</td>
      <td style={{ textAlign: "right", whiteSpace: "nowrap", fontWeight: raise ? 700 : undefined }}>
        {r.keep ? <span className="good">Keep {formatPeso(r.priceCentavos)}</span>
          : r.suggestedCentavos === null ? (r.status === "no_cost" ? "Add a cost" : "—") : `${est}${formatPeso(r.suggestedCentavos)}`}
        {raise && <div className="small muted">+{formatPeso(r.suggestedCentavos! - r.priceCentavos!)}</div>}
      </td>
    </tr>
  );
}
