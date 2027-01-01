import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { RestockForm } from "./RestockForm";
import { CAN_WRITE, MANAGES, requireMembership } from "@/lib/auth";
import { manilaDaysAgo, shortDate } from "@/lib/period";
import {
  daysSince, explain, forecastAll, formatRate, FRESH_DAYS, MIN_DAYS, MIN_SOLD, STATE_LABEL, WINDOW_DAYS,
  type RestockRow, type RestockState,
} from "@/lib/restock";

export const metadata: Metadata = { title: "Restock Forecast" };

const PILL: Record<RestockState, string> = { now: " bad", soon: " warn", ok: " good", no_supplier_days: " warn", not_enough: "", no_sales: "" };

export default async function RestockPage({ params }: PageProps<"/b/[businessId]/restock">) {
  const { businessId } = await params;
  const { supabase, role, job, business } = await requireMembership(businessId);
  const base = `/b/${business.id}`;
  if (role === "staff" && job === "creative") redirect(base);
  const canSet = MANAGES.includes(role);
  const today = manilaDaysAgo(0);

  const [numbers, newest, uncounted] = await Promise.all([
    supabase.rpc("restock_numbers", { p_business_id: business.id }, { count: "exact" }),
    supabase.from("orders").select("order_date").eq("business_id", business.id).neq("status", "cancelled").lte("order_date", today)
      .order("order_date", { ascending: false }).limit(1),
    supabase.from("products").select("id", { count: "exact", head: true })
      .eq("business_id", business.id).eq("is_active", true).eq("stock_tracked", false),
  ]);

  const title = (
    <div>
      <h1>Restock Forecast</h1>
      <p className="muted">When each product runs out, when to order, and how many. Plain math from your own orders, no AI.</p>
    </div>
  );
  if (numbers.error || newest.error) {
    // PGRST202: the function is not in this database yet.
    return (
      <div className="stack">
        {title}
        {numbers.error?.code === "PGRST202" ? (
          <p className="notice warn">
            Restock Forecast is not switched on in the database yet. The owner runs one SQL file in Supabase
            (supabase/migrations/20270102000001_restock_forecast.sql), then this page works.
          </p>
        ) : (
          <p className="notice error" role="alert">Could not load the forecast right now. Refresh the page to try again.</p>
        )}
      </div>
    );
  }

  const rows = (numbers.data ?? []) as RestockRow[];
  const age = daysSince(newest.data?.[0]?.order_date ?? null, today);
  const stale = age === null || age > FRESH_DAYS;
  const list = stale ? [] : forecastAll(rows, today);
  const now = list.filter((f) => f.state === "now").length;
  const soon = list.filter((f) => f.state === "soon").length;

  return (
    <div className="stack">
      {title}

      {rows.length === 0 ? (
        <div className="card stack">
          <p>No product has been counted yet. Count your best sellers once, then Verity can tell when they run out.</p>
          <div className="row"><Link className="btn small pri" href={`${base}/stock?show=count`}>Count stock</Link></div>
        </div>
      ) : stale ? (
        <div className="card stack">
          <p>
            {age === null ? "There are no orders yet." : `Your newest order is ${age} days old.`} A forecast from old orders would be wrong,
            so none is shown. Upload your latest orders first.
          </p>
          {CAN_WRITE.includes(role) && <div className="row"><Link className="btn small pri" href={`${base}/import`}>Upload orders</Link></div>}
        </div>
      ) : (
        <>
          <p className={`notice ${now + soon ? "warn" : "ok"}`} role="status">
            {now + soon === 0 ? "Nothing to order this week, from the products with enough data."
              : `${now} to order now, ${soon} to order within a week.`}
          </p>
          <div className="card tablewrap">
            <table>
              <thead>
                <tr>
                  <th>Product</th><th>Sold a day</th><th>Runs out</th><th>Order by</th><th>Order</th>
                  <th>{canSet ? "Supplier days · Days to keep" : "Supplier days"}</th>
                </tr>
              </thead>
              <tbody>
                {list.map((f) => (
                  <tr key={f.product_id} data-product={f.name} data-state={f.state}>
                    <td>
                      {f.name} <span className={`pill${PILL[f.state]}`}>{STATE_LABEL[f.state]}</span>
                      <details className="small muted"><summary>Show the math</summary>{explain(f)}</details>
                    </td>
                    <td>{f.perDay === null ? "—" : formatRate(f.perDay)}</td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      {f.runsOut === null ? "—" : f.daysLeft === 0 ? <b className="bad">Today</b>
                        : <>{shortDate(f.runsOut)}<div className="small muted">{f.daysLeft} {f.daysLeft === 1 ? "day" : "days"}</div></>}
                    </td>
                    <td style={{ whiteSpace: "nowrap" }}>{f.orderBy === null ? "—" : f.state === "now" ? <b className="bad">Now</b> : shortDate(f.orderBy)}</td>
                    <td>{f.quantity !== null && (f.state === "now" || f.state === "soon") ? <b>{f.quantity.toLocaleString("en-US")}</b> : "—"}</td>
                    <td>
                      {canSet ? (
                        <RestockForm businessId={business.id} productId={f.product_id} name={f.name} supplierDays={f.supplier_days} keepDays={f.keep_days} />
                      ) : (f.supplier_days ?? <span className="muted">Not set</span>)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {numbers.count !== null && numbers.count > rows.length && (
            <p className="notice warn">Showing {rows.length.toLocaleString("en-US")} of {numbers.count.toLocaleString("en-US")} counted products.</p>
          )}
        </>
      )}

      {rows.length > 0 && (uncounted.count ?? 0) > 0 && (
        <p className="small muted">
          {uncounted.count} {uncounted.count === 1 ? "product is" : "products are"} not here because {uncounted.count === 1 ? "it was" : "they were"} never counted.{" "}
          <Link href={`${base}/stock?show=count`}>Count stock</Link>
        </p>
      )}

      <details className="small muted">
        <summary>How we count, and what this cannot know</summary>
        <p>
          <b>Sold a day</b> is what buyers ordered in the last {WINDOW_DAYS} full days, without cancelled orders and returns that can be
          sold again. A newer product is averaged over its own days. With fewer than {MIN_DAYS} days or {MIN_SOLD} pieces there is no forecast.
        </p>
        <p>
          <b>Supplier days</b> is how long it takes from your order until the stock arrives. <b>Days to keep</b> is how long that new stock
          should last. Order = sold a day × (supplier days + days to keep) − what you have left.
        </p>
        <p>
          It does not know about a coming sale day, a new ad, or stock you already ordered: check those before you buy. If a product was
          out of stock lately, buyers wanted more than these numbers show. Verity never orders anything for you.
        </p>
      </details>
    </div>
  );
}
