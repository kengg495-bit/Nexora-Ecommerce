import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { adsSummary, analyse, explainAd, FRESH_DAYS, MAX_UNTAGGED, MIN_FINISHED, VERDICT_LABEL, type AdRow, type Verdict } from "@/lib/adsAnalyst";
import { CAN_WRITE, requireMembership, SEES_MONEY } from "@/lib/auth";
import { formatPeso } from "@/lib/money";
import { RANGES, resolveRange, shortDate } from "@/lib/period";
import { daysSince } from "@/lib/restock";

export const metadata: Metadata = { title: "Ads Analyst" };

const PILL: Record<Verdict, string> = { stop: " bad", watch: " warn", keep: " good", early: "", no_orders: " warn", no_spend: "" };
const peso = (c: number) => formatPeso(c, { whole: true });
const right = { textAlign: "right", whiteSpace: "nowrap" } as const;

export default async function AdsPage({ params, searchParams }: PageProps<"/b/[businessId]/ads">) {
  const { businessId } = await params;
  const sp = await searchParams;
  const { supabase, role, business } = await requireMembership(businessId);
  const base = `/b/${business.id}`;
  if (!SEES_MONEY.includes(role)) redirect(base);
  const range = resolveRange(sp.range);

  const [report, newest] = await Promise.all([
    supabase.rpc("ad_report", { p_business_id: business.id, p_from: range.from, p_to: range.to }, { count: "exact" }),
    supabase.from("orders").select("order_date").eq("business_id", business.id).neq("status", "cancelled").lte("order_date", range.to)
      .order("order_date", { ascending: false }).limit(1),
  ]);

  const title = (
    <div>
      <h1>Ads Analyst</h1>
      <p className="muted">Which ads really earn after returns, fees and ad spend. Plain math from your own orders, no AI.</p>
    </div>
  );
  if (report.error || newest.error) {
    // PGRST202: the function is not in this database yet.
    return (
      <div className="stack">
        {title}
        {report.error?.code === "PGRST202" ? (
          <p className="notice warn">
            Ads Analyst is not switched on in the database yet. The owner runs one SQL file in Supabase
            (supabase/migrations/20270103000001_ads_analyst.sql), then this page works.
          </p>
        ) : (
          <p className="notice error" role="alert">Could not load your ads right now. Refresh the page to try again.</p>
        )}
      </div>
    );
  }

  const rows = (report.data ?? []) as AdRow[];
  const age = daysSince(newest.data?.[0]?.order_date ?? null, range.to);
  const stale = age === null || age > FRESH_DAYS;
  const { list, untagged, unnamedSpend } = analyse(rows, stale, range.to);
  const summary = adsSummary(list);

  return (
    <div className="stack">
      {title}
      <nav className="row" aria-label="Period">
        {RANGES.map((r) => (
          <Link key={r.key} href={`${base}/ads?range=${r.key}`} className={`btn small${r.key === range.key ? " pri" : ""}`}
            aria-current={r.key === range.key ? "page" : undefined}>{r.label}</Link>
        ))}
      </nav>

      {list.length === 0 ? (
        <div className="card stack">
          <p>
            No campaign in this period yet. Two things are needed: your ad spend with its campaign name, and the same name on
            the orders that came from it.
          </p>
          <div className="row">
            <Link className="btn small pri" href={`${base}/costs`}>Ads and expenses</Link>
            {CAN_WRITE.includes(role) && <Link className="btn small" href={`${base}/orders?status=untagged`}>Tag orders</Link>}
          </div>
        </div>
      ) : (
        <>
          {stale && (
            <p className="notice warn">
              {age === null ? "There are no orders up to this period." : `The newest order is from ${shortDate(newest.data![0].order_date)}.`} Ads
              are not judged on old orders, because they would look worse than they are. Upload your latest orders first.
            </p>
          )}
          <p className={`notice ${summary.tone}`} role="status">{summary.text}</p>
          <div className="card tablewrap">
            <table>
              <thead>
                <tr>
                  <th>Campaign</th><th style={right}>Ad spend</th><th style={right}>Orders</th><th style={right}>Delivered</th>
                  <th style={right}>Returned</th><th style={right}>Waiting</th><th style={right}>Real profit</th>
                </tr>
              </thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r.campaign.toLowerCase()} data-campaign={r.campaign} data-verdict={r.verdict}>
                    <td>
                      {r.campaign} <span className={`pill${PILL[r.verdict]}`}>{VERDICT_LABEL[r.verdict]}</span>
                      <div className="small muted">{r.why}</div>
                      {r.orders > 0 && r.spend > 0 && <details className="small muted"><summary>Show the math</summary>{explainAd(r)}</details>}
                    </td>
                    <td style={right}>{r.spend ? peso(r.spend) : "—"}{r.last_spend && <div className="small muted">until {shortDate(r.last_spend)}</div>}</td>
                    <td style={right}>{r.orders.toLocaleString("en-US")}</td>
                    <td style={right}>{r.delivered.toLocaleString("en-US")}</td>
                    <td style={right}>{r.returned.toLocaleString("en-US")}{r.returnRate !== null && <div className="small muted">{Math.round(r.returnRate * 100)}%</div>}</td>
                    <td style={right}>{r.waiting.toLocaleString("en-US")}</td>
                    <td style={right}>{r.spend > 0 && r.orders > 0 ? <b className={r.profit < 0 ? "bad" : "good"}>{peso(r.profit)}</b> : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {report.count !== null && report.count > rows.length && (
            <p className="notice warn">Showing {rows.length.toLocaleString("en-US")} of {report.count.toLocaleString("en-US")} campaigns, the biggest spend first.</p>
          )}
        </>
      )}

      {untagged.orders > 0 && (
        <p className="small muted" data-untagged={untagged.orders}>
          {untagged.orders.toLocaleString("en-US")} {untagged.orders === 1 ? "order" : "orders"} in this period ({Math.round(untagged.share * 100)}%)
          {" "}{untagged.orders === 1 ? "has" : "have"} no campaign tag and {untagged.orders === 1 ? "is" : "are"} in no row above. Verity never guesses where an order came from.{" "}
          {CAN_WRITE.includes(role) && <Link href={`${base}/orders?status=untagged`}>Tag them</Link>}
        </p>
      )}
      {unnamedSpend > 0 && (
        <p className="small muted">
          {peso(unnamedSpend)} of ad spend has no campaign name and is in no row above. <Link href={`${base}/costs`}>See ad spend</Link>
        </p>
      )}

      <details className="small muted">
        <summary>How we count, and what this cannot know</summary>
        <p>
          <b>Real profit</b> = what delivered orders earned after product cost, shipping and fees, minus what returned orders cost you, minus
          all of the ad spend. Orders still waiting are not in it. Salaries, rent and other expenses are not split between ads.
        </p>
        <p>
          A campaign is judged from {MIN_FINISHED} finished orders, and only when most of its orders are finished. While more than{" "}
          {Math.round(MAX_UNTAGGED * 100)}% of your orders have no tag, Verity says Watch in place of Stop, because some may belong to that ad.
          For sales that came without an ad, use a tag like “organic”.
        </p>
        <p>
          It counts only the tags people gave, and ad spend only until the date shown. Buyers who saw an ad and ordered later somewhere else are
          missed. Verity never changes your ads: you decide.
        </p>
      </details>
    </div>
  );
}
