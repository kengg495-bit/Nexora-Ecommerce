import { HelpTip } from "../HelpTip";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireMembership, SEES_MONEY } from "@/lib/auth";
import { formatBps, formatPeso } from "@/lib/money";
import { shortDate } from "@/lib/period";
import {
  AD_PACE_DAYS, addDays, buildCashFlow, CREDIT_TERMS_DAYS, HORIZON_DAYS, parseCash, PAYOUT_DAYS, SHIP_WITHIN_DAYS,
  TRANSIT_DAYS, weeks, type CashOrder,
} from "@/lib/profit/cashFlow";

export const metadata: Metadata = { title: "Cash flow" };

const READ = 1000; // the most rows Supabase returns in one read
const manilaToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });

type OrderRow = {
  id: string; status: string; payment_method: string; collected_by: string; channel: string; order_date: string;
  shipped_at: string | null; delivered_at: string | null; payment_due_date: string | null; settlement_status: string;
  collect_amount_centavos: number;
};
type FeeRow = { order_id: string; collection_fee_centavos: number; platform_fee_centavos: number };
const manilaDate = (ts: string | null) => (ts ? new Date(ts).toLocaleDateString("en-CA", { timeZone: "Asia/Manila" }) : null);

export default async function CashFlowPage({ params, searchParams }: PageProps<"/b/[businessId]/cash-flow">) {
  const { businessId } = await params;
  const sp = await searchParams;
  const { supabase, role, business } = await requireMembership(businessId);
  const base = `/b/${business.id}`;
  if (!SEES_MONEY.includes(role)) redirect(base);

  const today = manilaToday();
  const since = addDays(today, -120);
  const cash = parseCash(sp.cash);
  const open = ["pending", "confirmed", "shipped", "delivered"];

  const [{ data: orders, error }, { data: fees }, { data: ads }, { data: bills }] = await Promise.all([
    supabase.from("orders")
      .select("id, status, payment_method, collected_by, channel, order_date, shipped_at, delivered_at, payment_due_date, settlement_status, collect_amount_centavos")
      .eq("business_id", business.id).in("status", open).in("settlement_status", ["pending", "disputed"])
      .gte("order_date", since).order("order_date", { ascending: false }).limit(READ),
    supabase.from("order_profit").select("order_id, collection_fee_centavos, platform_fee_centavos")
      .eq("business_id", business.id).in("status", open).gte("order_date", since).limit(READ * 3),
    supabase.from("ad_spend").select("spend_date, amount_centavos")
      .eq("business_id", business.id).gte("spend_date", addDays(today, -(AD_PACE_DAYS - 1))).lte("spend_date", today).limit(READ),
    supabase.from("expenses").select("expense_date, amount_centavos")
      .eq("business_id", business.id).gte("expense_date", addDays(today, -29)).lte("expense_date", today).limit(READ),
  ]);
  if (error) throw new Error(error.message);

  const feeBy = new Map(((fees ?? []) as FeeRow[]).map((f) => [f.order_id, f]));
  const rows = (orders ?? []) as OrderRow[];
  const cashOrders: CashOrder[] = rows.map((o) => ({
    ...o,
    shipped_on: manilaDate(o.shipped_at),
    delivered_on: manilaDate(o.delivered_at),
    collection_fee_centavos: Number(feeBy.get(o.id)?.collection_fee_centavos ?? 0),
    platform_fee_centavos: Number(feeBy.get(o.id)?.platform_fee_centavos ?? 0),
  }));
  const cf = buildCashFlow({
    today, orders: cashOrders, deliveryRateBps: business.est_delivery_rate_bps,
    adSpend: (ads ?? []) as { spend_date: string; amount_centavos: number }[],
    expenses: (bills ?? []) as { expense_date: string; amount_centavos: number }[],
    cashOnHandCentavos: cash,
  });
  const byWeek = weeks(cf.days);
  const busy = cf.days.filter((d) => d.inCentavos > 0 || d.outCentavos > cf.adPerDay);
  const last = cf.days[cf.days.length - 1];

  return (
    <div className="stack">
      <div>
        <h1>Cash flow</h1>
        <p className="muted">The next {HORIZON_DAYS} days: payouts coming in from couriers and platforms, and ads and bills going out.</p>
      </div>
      <HelpTip page="cash-flow" />

      <form className="row" method="get" style={{ alignItems: "flex-end" }}>
        <div style={{ flex: "0 1 220px" }}>
          <label htmlFor="cash">Cash on hand today (₱)</label>
          <input id="cash" name="cash" type="text" inputMode="decimal" defaultValue={cash === null ? "" : String(cash / 100)}
            placeholder="e.g. 25000" />
        </div>
        <button className="btn small pri" type="submit">Update</button>
        <span className="small muted">Optional. Only used on this page, never saved.</span>
      </form>

      <p style={{ fontSize: 18 }}>
        {cf.dip ? (
          <>
            ⚠️ <b className="bad">Cash dip on {shortDate(cf.lowest.date)}</b>:{" "}
            {cf.hasCash
              ? <>you may be short by <b className="bad">{formatPeso(Math.abs(cf.lowest.balanceCentavos), { whole: true })}</b>.</>
              : <>by then <b className="bad">{formatPeso(Math.abs(cf.lowest.balanceCentavos), { whole: true })}</b> more goes out than comes in. Add your cash on hand to see if it is enough.</>}
          </>
        ) : (
          <>
            Next {HORIZON_DAYS} days: <b className="good">{formatPeso(cf.totalIn, { whole: true })}</b> coming in,{" "}
            <b>{formatPeso(cf.totalOut, { whole: true })}</b> going out.{" "}
            {cf.hasCash && <>You should end with about <b>{formatPeso(last.balanceCentavos, { whole: true })}</b>.</>}
          </>
        )}
      </p>

      {cf.late.count > 0 && (
        <p className="small">
          <span className="pill warn">Late</span> {cf.late.count} {cf.late.count === 1 ? "payout is" : "payouts are"} past the usual
          date ({formatPeso(cf.late.centavos, { whole: true })}). They are not counted below.{" "}
          <Link href={`${base}/recovery`}>Chase them in Money recovery →</Link>
        </p>
      )}

      <section className="section mint">
        <div className="section-h"><h2>By week</h2><span className="muted">from {shortDate(today)}</span></div>
        <div className="section-body tablewrap">
          <table>
            <thead>
              <tr>
                <th>Week</th><th style={{ textAlign: "right" }}>Coming in</th><th style={{ textAlign: "right" }}>Going out</th>
                <th style={{ textAlign: "right" }}>{cf.hasCash ? "Cash at the end" : "Running total"}</th>
              </tr>
            </thead>
            <tbody>
              {byWeek.map((w) => (
                <tr key={w.from}>
                  <td>{shortDate(w.from)} – {shortDate(w.to)}</td>
                  <td style={{ textAlign: "right" }} className="good">{formatPeso(w.inCentavos, { whole: true })}</td>
                  <td style={{ textAlign: "right" }}>{formatPeso(-w.outCentavos, { whole: true })}</td>
                  <td style={{ textAlign: "right", fontWeight: 600 }} className={w.endBalance < 0 ? "bad" : undefined}>
                    {formatPeso(w.endBalance, { whole: true })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {busy.length > 0 && (
        <details>
          <summary>Day by day ({busy.length} days with a payout or a bill)</summary>
          <div className="tablewrap">
            <table>
              <thead>
                <tr><th>Day</th><th style={{ textAlign: "right" }}>In</th><th style={{ textAlign: "right" }}>Out</th><th style={{ textAlign: "right" }}>{cf.hasCash ? "Cash" : "Running total"}</th></tr>
              </thead>
              <tbody>
                {busy.map((d) => (
                  <tr key={d.date}>
                    <td>{shortDate(d.date)}</td>
                    <td style={{ textAlign: "right" }}>{d.inCentavos ? formatPeso(d.inCentavos, { whole: true }) : "—"}</td>
                    <td style={{ textAlign: "right" }}>{formatPeso(-d.outCentavos, { whole: true })}</td>
                    <td style={{ textAlign: "right" }} className={d.balanceCentavos < 0 ? "bad" : undefined}>{formatPeso(d.balanceCentavos, { whole: true })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}

      <details className="small muted">
        <summary>How we count</summary>
        <p>
          <b>Coming in</b>: orders not paid out yet. A delivered order is paid out {PAYOUT_DAYS.courier} days after delivery
          by the courier (COD), {PAYOUT_DAYS.shopee} days by Shopee and {PAYOUT_DAYS.tiktok} days by TikTok Shop, minus their
          fees. Orders still on the way arrive {TRANSIT_DAYS} days after shipping, and orders not shipped yet ship within
          {" "}{SHIP_WITHIN_DAYS} days; both count at your expected delivery rate ({formatBps(business.est_delivery_rate_bps)}).
          Credit-terms orders pay on their due date ({CREDIT_TERMS_DAYS} days after delivery when none is set). Payouts past
          their usual date are shown as late, not counted.
        </p>
        <p>
          <b>Going out</b>: ads at your pace over the last {AD_PACE_DAYS} days ({formatPeso(cf.adPerDay, { whole: true })} a day),
          and every expense from the last 30 days again on the same day next month. Restocking and shipping you pay up front
          are not included yet: keep room for them.
        </p>
        {rows.length >= READ && <p>Only your latest {READ} unpaid orders are counted.</p>}
      </details>
    </div>
  );
}
