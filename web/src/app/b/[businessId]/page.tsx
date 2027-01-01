import Link from "next/link";
import { WeeklyProfitChart, type Week } from "@/components/WeeklyProfitChart";
import { CAN_WRITE, requireMembership, SEES_MONEY } from "@/lib/auth";
import { formatBps, formatPeso } from "@/lib/money";
import { RANGES, resolveRange } from "@/lib/period";
import { buildAttention, SHIP_DAYS, UNPAID_DAYS, type AttentionItem } from "@/lib/attention";
import { stockSummary, type StockProduct } from "@/lib/stock";
import { averageShipping, buildSavedYou, type SavedYou } from "@/lib/savedYou";
import { TrySampleButton } from "./SampleShop";
import { GettingStarted } from "./GettingStarted";
import { HelpTip } from "./HelpTip";

const UNPAID_READ = 1000; // the most rows Supabase returns in one read
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);
const ymd = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });

function daysLeft(iso: string | null) {
  if (!iso) return null;
  return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000));
}

type Breakdown = {
  delivered_revenue_centavos: number;
  delivered_cogs_centavos: number;
  delivered_shipping_centavos: number;
  delivered_fees_centavos: number;
  delivered_profit_centavos: number;
  rts_loss_centavos: number;
  open_expected_centavos: number;
  ad_spend_centavos: number;
  expenses_centavos: number;
  estimated_profit_centavos: number;
  products_missing_cost: number;
};
type Summary = {
  orders_count: number;
  delivered_count: number;
  rts_count: number;
  open_count: number;
  rts_rate_bps: number | null;
  verified_profit_centavos: number;
  estimated_profit_centavos: number;
  awaiting_settlement_centavos: number;
  overdue_centavos: number;
};
type ProductRow = {
  product_id: string | null;
  product_name: string;
  orders_count: number;
  units_delivered: number;
  rts_orders: number;
  revenue_centavos: number;
  profit_centavos: number;
  missing_cost: boolean;
};

export default async function BusinessHome({ params, searchParams }: PageProps<"/b/[businessId]">) {
  const { businessId } = await params;
  const sp = await searchParams;
  const { supabase, user, role, business } = await requireMembership(businessId);
  const base = `/b/${business.id}`;
  const firstName = String(user.user_metadata?.full_name ?? user.user_metadata?.name ?? "").split(" ")[0];
  const left = business.plan === "trial" ? daysLeft(business.trial_ends_at) : null;
  const canWrite = CAN_WRITE.includes(role);
  const manager = role === "owner" || role === "admin";

  // Only "is there at least one order?" is needed here; fetching one row is faster than counting all.
  const { data: anyOrder } = await supabase.from("orders").select("id").eq("business_id", business.id).limit(1);
  const totalOrders = anyOrder?.length ?? 0;

  const header = (
    <>
      <h1>Hi{firstName ? ` ${firstName}` : ""} 👋</h1>
      {left !== null && (
        <p className="notice">
          Free trial: <b>{left} {left === 1 ? "day" : "days"} left</b>. Everything is unlocked while you try it.
        </p>
      )}
    </>
  );

  if (!totalOrders) {
    return (
      <div className="stack">
        {header}
        {manager && <GettingStarted supabase={supabase} businessId={business.id} />}
        <div className="card stack">
          <h2>Start with last month&apos;s orders</h2>
          <p className="muted">
            Upload the order export from Shopee, TikTok Shop or Lazada, or your own order sheet. Verity shows what you
            really kept after returns, COD fees, shipping and ads.
          </p>
          {canWrite ? (
            <div className="row">
              <Link className="btn pri" href={`${base}/import`}>Upload orders</Link>
              <a className="btn" href="/samples/sample-orders.csv" download>Download a sample file</a>
            </div>
          ) : (
            <p className="muted small">Ask the owner or staff to upload the first orders.</p>
          )}
        </div>
        {manager && (
          <div className="card stack">
            <h2>No file ready? Try a sample shop first</h2>
            <p className="muted">
              Load a made-up skincare shop with a month of orders, returns, a courier payout report and ad spend. See your
              Profit Leak Audit in seconds, then remove the sample with one click.
            </p>
            <div className="row"><TrySampleButton businessId={business.id} /></div>
          </div>
        )}
      </div>
    );
  }

  if (!SEES_MONEY.includes(role)) return <StaffHome base={base} businessId={business.id} header={header} />;

  const range = resolveRange(sp.range);
  const args = { p_business_id: business.id, p_from: range.from, p_to: range.to };
  const unpaidCutoff = daysAgo(UNPAID_DAYS);
  // Everything at once: the profit numbers and the "Needs attention" checks.
  // The period in Manila time, for tables that store a timestamp instead of an order date.
  const periodStart = `${range.from}T00:00:00+08:00`;
  const periodEnd = `${range.to}T23:59:59.999+08:00`;
  const [{ data: bd }, { data: sm }, { data: weeks }, { data: products }, { data: unpaidRows }, { count: codToConfirm }, { count: lateToShip }, stockRead, wonRead, codFlagRead] =
    await Promise.all([
      supabase.rpc("profit_breakdown", args).single<Breakdown>(),
      supabase.rpc("profit_summary", args).single<Summary>(),
      supabase.rpc("profit_by_week", args),
      supabase.rpc("profit_by_product", args),
      // Delivered COD, pickup or marketplace orders the courier or platform has not paid out after UNPAID_DAYS.
      // Credit terms are left out: they have their own due date (the overdue item).
      supabase
        .from("orders")
        .select("collect_amount_centavos")
        .eq("business_id", business.id)
        .eq("status", "delivered")
        .in("settlement_status", ["pending", "disputed"])
        .in("payment_method", ["cod", "cop", "marketplace"])
        .in("collected_by", ["courier", "platform"])
        .or(`delivered_at.lt.${unpaidCutoff.toISOString()},and(delivered_at.is.null,order_date.lt.${ymd(daysAgo(UNPAID_DAYS + 4))})`)
        .limit(UNPAID_READ),
      supabase.from("ai_actions").select("id", { count: "exact", head: true })
        .eq("business_id", business.id).eq("status", "needs_ok").eq("kind", "cod_confirm"),
      supabase.from("orders").select("id", { count: "exact", head: true })
        .eq("business_id", business.id).in("status", ["pending", "confirmed"]).lt("order_date", ymd(daysAgo(SHIP_DAYS))),
      // Counted products, for "out of stock" (fails quietly before the stock SQL is run).
      supabase.from("products").select("id, name, sku, stock_tracked, stock_on_hand, low_stock_at")
        .eq("business_id", business.id).eq("is_active", true).eq("stock_tracked", true).limit(2000),
      // "Verity saved you": claims won, and orders the COD Risk Check flagged, in this period.
      supabase.from("recovery_claims").select("amount_centavos")
        .eq("business_id", business.id).eq("status", "won").gte("resolved_at", periodStart).lte("resolved_at", periodEnd).limit(1000),
      supabase.from("ai_actions").select("ref_id")
        .eq("business_id", business.id).eq("kind", "cod_confirm").not("ref_id", "is", null)
        .gte("created_at", periodStart).lte("created_at", periodEnd).limit(200), // ids go in one URL below
    ]);
  const saved = await savedYou(supabase, business.id, business.rts_fee_bps, wonRead.data ?? [],
    ((codFlagRead.data ?? []) as { ref_id: string }[]).map((r) => r.ref_id));
  const b = bd as Breakdown;
  const s = sm as Summary;
  const prods = (products ?? []) as ProductRow[];
  const winners = prods.filter((p) => p.profit_centavos > 0).slice(0, 5);
  const losers = prods.filter((p) => p.profit_centavos < 0).sort((a, c) => a.profit_centavos - c.profit_centavos).slice(0, 5);
  const est = Number(b.estimated_profit_centavos);
  const unpaid = (unpaidRows ?? []) as { collect_amount_centavos: number }[];
  const attention = buildAttention({
    unpaid: {
      count: unpaid.length,
      centavos: unpaid.reduce((t, r) => t + Number(r.collect_amount_centavos), 0),
      capped: unpaid.length >= UNPAID_READ,
    },
    codToConfirm: codToConfirm ?? 0,
    lateToShip: lateToShip ?? 0,
    overdueCentavos: Number(s.overdue_centavos),
    losers: losers.map((p) => ({ name: p.product_name, profitCentavos: Number(p.profit_centavos) })),
    productsMissingCost: Number(b.products_missing_cost),
    rtsRateBps: s.rts_rate_bps === null ? null : Number(s.rts_rate_bps),
    finishedOrders: Number(s.delivered_count) + Number(s.rts_count),
    stock: stockRead.error ? undefined : stockSummary((stockRead.data ?? []) as StockProduct[]),
  });
  const sales = Number(b.delivered_revenue_centavos);

  return (
    <div className="stack">
      <div className="row between">
        <div>{header}</div>
      </div>

      {manager && <GettingStarted supabase={supabase} businessId={business.id} />}
      {SEES_MONEY.includes(role) && <HelpTip page="home" />}

      <nav className="row" aria-label="Period">
        {RANGES.map((r) => (
          <Link key={r.key} href={`${base}?range=${r.key}`} className={`btn small${r.key === range.key ? " pri" : ""}`}
            aria-current={r.key === range.key ? "page" : undefined}>{r.label}</Link>
        ))}
      </nav>

      {/* Today in 10 seconds */}
      <p style={{ fontSize: 18 }}>
        {range.label}: from <b>{formatPeso(sales, { whole: true })}</b> in delivered sales, you {est >= 0 ? "kept" : "lost"}{" "}
        <b className={est >= 0 ? "good" : "bad"}>{formatPeso(Math.abs(est), { whole: true })}</b> after every cost.{" "}
        {Number(s.awaiting_settlement_centavos) > 0 && (
          <>Couriers and platforms still owe you <b>{formatPeso(s.awaiting_settlement_centavos, { whole: true })}</b>.</>
        )}
      </p>

      <Section title="Store performance" right={range.label}>
        <div className="metrics">
        <Tile label="Estimated profit" value={formatPeso(est, { whole: true })} tone={est >= 0 ? "good" : "bad"}
          help="Every order, with orders still on the way counted at your expected delivery rate, minus ads and expenses." />
        <Tile label="Verified profit" value={formatPeso(s.verified_profit_centavos, { whole: true })}
          help="Only orders proven by a remittance or payout report, minus all ads and expenses." />
        <Tile label="Still owed to you" value={formatPeso(s.awaiting_settlement_centavos, { whole: true })}
          help="Delivered orders the courier or marketplace has not paid out yet." />
        <Tile label="Return rate (RTS)" value={formatBps(s.rts_rate_bps)}
          help={`${s.rts_count} returned of ${Number(s.delivered_count) + Number(s.rts_count)} finished orders.`} />
        </div>
      </Section>

      <p className="small">
        <Link href={`${base}/audit?range=${range.key}`}>See where your money leaks: Profit Leak Audit →</Link>
        {" · "}
        <Link href={`${base}/data-health`}>Is anything missing? Check your data →</Link>
      </p>

      <SavedYouBox saved={saved} base={base} period={range.label} />

      <NeedsAttention items={attention} base={base} canWrite={canWrite} />

      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", alignItems: "start" }}>
        <Section title="Where the money went" tone="lilac">
          <table>
            <tbody>
              <Line label="Delivered sales" value={b.delivered_revenue_centavos} />
              <Line label="Cost of goods" value={-b.delivered_cogs_centavos} />
              <Line label="Shipping and packaging" value={-b.delivered_shipping_centavos} />
              <Line label="COD and marketplace fees" value={-b.delivered_fees_centavos} />
              <Line label="Profit from delivered orders" value={b.delivered_profit_centavos} strong />
              <Line label={`Returned parcels (${s.rts_count})`} value={b.rts_loss_centavos} />
              <Line label={`Orders still on the way (${s.open_count}), expected`} value={b.open_expected_centavos} />
              <Line label="Ad spend" value={-b.ad_spend_centavos} />
              <Line label="Other expenses" value={-b.expenses_centavos} />
              <Line label="Estimated profit" value={b.estimated_profit_centavos} strong />
            </tbody>
          </table>
        </Section>
        <Section title="Profit by week">
          <WeeklyProfitChart weeks={(weeks ?? []) as Week[]} />
        </Section>
      </div>

      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", alignItems: "start" }}>
        <ProductList title="Best products" tone="mint" rows={winners} empty="No profitable products in this period yet." />
        <ProductList title="Products losing money" tone="apricot" rows={losers} empty="None. Every product made money. 🎉"
          footer={<Link href={`${base}/profit-guard?range=${range.key}`}>See prices that fix this in Profit Guard →</Link>} />
      </div>

      {canWrite && (
        <p className="small muted">
          Numbers come from your uploads. <Link href={`${base}/import`}>Upload the latest orders or a courier report</Link> to
          keep them fresh.
        </p>
      )}
    </div>
  );
}

type Db = Awaited<ReturnType<typeof requireMembership>>["supabase"];

/** Flagged orders that were cancelled before shipping, and the shop's usual shipping cost to price them. */
async function savedYou(supabase: Db, businessId: string, rtsFeeBps: number, won: { amount_centavos: number }[], flagged: string[]) {
  let codStopped = 0;
  let avgShippingCentavos: number | null = null;
  const ids = [...new Set(flagged)];
  if (ids.length) {
    const [{ count }, { data: ship }] = await Promise.all([
      supabase.from("orders").select("id", { count: "exact", head: true })
        .eq("business_id", businessId).eq("status", "cancelled").in("id", ids),
      supabase.from("orders").select("shipping_cost_centavos")
        .eq("business_id", businessId).gt("shipping_cost_centavos", 0).order("order_date", { ascending: false }).limit(200),
    ]);
    codStopped = count ?? 0;
    avgShippingCentavos = averageShipping((ship ?? []) as { shipping_cost_centavos: number }[]);
  }
  return buildSavedYou({ wonClaims: won, codStopped, avgShippingCentavos, rtsFeeBps: Number(rtsFeeBps) });
}

function SavedYouBox({ saved, base, period }: { saved: SavedYou; base: string; period: string }) {
  return (
    <Section title="Verity saved you" tone="mint" right={period}>
      {saved.empty ? (
        <p className="muted small">
          Nothing yet in this period. When you win a claim in <Link href={`${base}/recovery`}>Money recovery</Link> or
          stop a risky COD order before it ships, the money shows here.
        </p>
      ) : (
        <div className="stack">
          <div className="saved-total">
            <span className="value good">{formatPeso(saved.totalCentavos, { whole: true })}</span>
            <span className="muted small">got back or not lost</span>
          </div>
          <ul className="saved-lines">
            {saved.lines.map((l) => (
              <li key={l.key}>
                <span>{l.label} <span className="muted">· {l.count}</span></span>
                <b>{l.centavos === null ? "—" : formatPeso(l.centavos, { whole: true })}</b>
                <span className="small muted">{l.detail}</span>
              </li>
            ))}
          </ul>
          <details className="small muted">
            <summary>How we count</summary>
            Only things a person recorded: claims you marked as won, and orders the COD Risk Check flagged that you
            cancelled before shipping. Fees caught and other savings will be added as Verity learns them. We never count
            sales you made anyway.
          </details>
        </div>
      )}
    </Section>
  );
}

function NeedsAttention({ items, base, canWrite }: { items: AttentionItem[]; base: string; canWrite: boolean }) {
  return (
    <Section title={`Needs attention${items.length ? ` · ${items.length}` : ""}`} tone="apricot">
      {items.length === 0 ? (
        <p className="muted small">All clear. Nothing needs you right now. ✅</p>
      ) : (
        <ul className="attention">
          {items.map((it) => (
            <li key={it.key}>
              <span className="attention-icon" aria-hidden>{it.icon}</span>
              <span className="attention-title">{it.title}</span>
              <span className="attention-detail muted">{it.detail}</span>
              {(canWrite || !it.href.startsWith("/import")) && (
                <Link className={it.primary ? "btn small pri" : "btn small"} href={`${base}${it.href}`}>
                  {it.cta}
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function Section({ title, right, tone, children }: { title: string; right?: React.ReactNode; tone?: "mint" | "lilac" | "apricot"; children: React.ReactNode }) {
  return (
    <section className={`section${tone ? ` ${tone}` : ""}`}>
      <div className="section-h">
        <h2>{title}</h2>
        {right && <span className="muted">{right}</span>}
      </div>
      <div className="section-body tablewrap">{children}</div>
    </section>
  );
}

function Tile({ label, value, help, tone }: { label: string; value: string; help: string; tone?: "good" | "bad" }) {
  return (
    <div className="metric">
      <div className="muted">{label}</div>
      <div className={`value${tone ? ` ${tone}` : ""}`}>{value}</div>
      <div className="small muted">{help}</div>
    </div>
  );
}

function Line({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  const v = Number(value);
  return (
    <tr style={strong ? { fontWeight: 700 } : undefined}>
      <td>{label}</td>
      <td style={{ textAlign: "right", whiteSpace: "nowrap" }} className={strong ? (v >= 0 ? "good" : "bad") : undefined}>
        {formatPeso(v)}
      </td>
    </tr>
  );
}

function ProductList({ title, tone, rows, empty, footer }: { title: string; tone: "mint" | "apricot"; rows: ProductRow[]; empty: string; footer?: React.ReactNode }) {
  return (
    <Section title={title} tone={tone}>
      {rows.length === 0 ? (
        <p className="muted small">{empty}</p>
      ) : (
        <table>
          <thead><tr><th>Product</th><th>Sold</th><th>Returned</th><th style={{ textAlign: "right" }}>Profit</th></tr></thead>
          <tbody>
            {rows.map((p) => (
              <tr key={`${p.product_id}-${p.product_name}`}>
                <td>{p.product_name}{p.missing_cost && <span className="pill" title="No cost yet"> no cost</span>}</td>
                <td>{p.units_delivered}</td>
                <td>{p.rts_orders}</td>
                <td style={{ textAlign: "right" }} className={p.profit_centavos >= 0 ? "good" : "bad"}>{formatPeso(p.profit_centavos)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {footer && rows.length > 0 && <p className="small" style={{ marginTop: 8 }}>{footer}</p>}
    </Section>
  );
}

async function StaffHome({ base, businessId, header }: { base: string; businessId: string; header: React.ReactNode }) {
  const { supabase } = await requireMembership(businessId);
  const counts = await Promise.all(
    [["pending", "confirmed"], ["shipped"], ["refused", "failed_delivery", "unclaimed", "returned_to_seller"]].map((st) =>
      supabase.from("orders").select("id", { count: "exact", head: true }).eq("business_id", businessId).in("status", st),
    ),
  );
  const [toShip, onTheWay, returned] = counts.map((c) => c.count ?? 0);
  return (
    <div className="stack">
      {header}
      <div className="grid">
        <div className="card"><div className="small muted">To ship</div><div style={{ fontSize: 28, fontWeight: 700 }}>{toShip}</div></div>
        <div className="card"><div className="small muted">On the way</div><div style={{ fontSize: 28, fontWeight: 700 }}>{onTheWay}</div></div>
        <div className="card"><div className="small muted">Returned (RTS)</div><div style={{ fontSize: 28, fontWeight: 700 }}>{returned}</div></div>
      </div>
      <div className="row">
        <Link className="btn pri" href={`${base}/import`}>Upload orders or a courier report</Link>
        <Link className="btn" href={`${base}/orders`}>See orders</Link>
      </div>
    </div>
  );
}
