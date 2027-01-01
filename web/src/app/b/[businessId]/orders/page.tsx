import type { Metadata } from "next";
import Link from "next/link";
import { TagForm } from "./TagForm";
import { CAN_WRITE, requireMembership, SEES_MONEY } from "@/lib/auth";
import { campaignNames } from "@/lib/campaignNames";
import { STATUS_LABEL, type OrderStatus } from "@/lib/imports.ts";
import { formatPeso } from "@/lib/money";
import { STALE_ORDER_DAYS } from "@/lib/dataHealth";
import { OPEN_STATUSES } from "@/lib/orderFlow";
import { manilaDaysAgo } from "@/lib/period";
import { HelpTip } from "../HelpTip";

export const metadata: Metadata = { title: "Orders" };

const PAGE = 50;
const FILTERS = [
  { key: "all", label: "All", statuses: null },
  { key: "open", label: "Open", statuses: OPEN_STATUSES },
  // Open for too long (from Data health). Oldest first.
  { key: "stale", label: `Open over ${STALE_ORDER_DAYS} days`, statuses: OPEN_STATUSES },
  // From the Ads Analyst; its button shows only there.
  { key: "untagged", label: "No campaign tag", statuses: null },
  { key: "delivered", label: "Delivered", statuses: ["delivered"] },
  { key: "rts", label: "Returned (RTS)", statuses: ["refused", "failed_delivery", "unclaimed", "returned_to_seller"] },
  { key: "cancelled", label: "Cancelled", statuses: ["cancelled"] },
] as const;
const CHANNEL: Record<string, string> = {
  shopee: "Shopee", tiktok: "TikTok Shop", lazada: "Lazada", facebook: "Facebook", instagram: "Instagram", website: "Website", other: "Other",
};

export default async function OrdersPage({ params, searchParams }: PageProps<"/b/[businessId]/orders">) {
  const { businessId } = await params;
  const sp = await searchParams;
  const { supabase, role, business } = await requireMembership(businessId);
  const money = SEES_MONEY.includes(role);
  const filter = FILTERS.find((f) => f.key === sp.status) ?? FILTERS[0];
  const stale = filter.key === "stale";
  const page = Math.max(1, Number(sp.page) || 1);
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 60) : "";

  let query = supabase
    .from("orders")
    .select("id, external_ref, order_date, channel, customer_name, city, status, collect_amount_centavos, courier, tracking_number, data_confidence", { count: "exact" })
    .eq("business_id", business.id)
    .order("order_date", { ascending: stale })
    .order("external_ref", { ascending: false })
    .range((page - 1) * PAGE, page * PAGE - 1);
  if (filter.statuses) query = query.in("status", filter.statuses as unknown as string[]);
  if (stale) query = query.lt("order_date", manilaDaysAgo(STALE_ORDER_DAYS));
  if (filter.key === "untagged") query = query.is("campaign", null).neq("status", "cancelled");
  if (q) query = query.or(`external_ref.ilike.%${q.replace(/[%,()]/g, "")}%,customer_name.ilike.%${q.replace(/[%,()]/g, "")}%,tracking_number.ilike.%${q.replace(/[%,()]/g, "")}%`);
  const { data: orders, count } = await query;

  const profit = new Map<string, { revenue: number; contribution: number; confidence: string }>();
  if (money && orders?.length) {
    const { data } = await supabase
      .from("order_profit")
      .select("order_id, revenue_centavos, contribution_centavos, confidence")
      .in("order_id", orders.map((o) => o.id));
    for (const p of data ?? []) profit.set(p.order_id, { revenue: p.revenue_centavos, contribution: p.contribution_centavos, confidence: p.confidence });
  }
  // Read apart from the list, so the orders still show when the tags cannot be read.
  const canTag = CAN_WRITE.includes(role);
  const [{ data: tagRows }, names] = orders?.length
    ? await Promise.all([
      supabase.from("orders").select("id, campaign").eq("business_id", business.id).in("id", orders.map((o) => o.id)),
      canTag ? campaignNames(supabase, business.id, money) : [],
    ])
    : [{ data: null }, []];
  const tags = tagRows && new Map(tagRows.map((t) => [t.id as string, t.campaign as string | null]));
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  const link = (over: Record<string, string | number>) => {
    const u = new URLSearchParams({ status: filter.key, ...(q ? { q } : {}), page: String(page), ...Object.fromEntries(Object.entries(over).map(([k, v]) => [k, String(v)])) });
    return `/b/${business.id}/orders?${u}`;
  };

  return (
    <div className="stack">
      <div className="row between">
        <h1 style={{ margin: 0 }}>Orders</h1>
        <div className="row">
          <span className="muted small">{(count ?? 0).toLocaleString()} orders</span>
          <Link className="btn small" href={`/b/${business.id}/orders/board`}>Board view</Link>
          {CAN_WRITE.includes(role) && <Link className="btn small pri" href={`/b/${business.id}/orders/new`}>+ Encode an order</Link>}
        </div>
      </div>
      <HelpTip page="orders" />
      <div className="row between">
        <nav className="row" aria-label="Filter by status">
          {FILTERS.filter((f) => f.key !== "untagged" || filter.key === "untagged").map((f) => (
            <Link key={f.key} href={link({ status: f.key, page: 1 })} className={`btn small${f.key === filter.key ? " pri" : ""}`}
              aria-current={f.key === filter.key ? "page" : undefined}>{f.label}</Link>
          ))}
        </nav>
        <form className="row" action={`/b/${business.id}/orders`}>
          <input type="hidden" name="status" value={filter.key} />
          <input type="text" name="q" defaultValue={q} placeholder="Order no., buyer or tracking" aria-label="Search orders" style={{ width: 240 }} />
          <button className="btn small" type="submit">Search</button>
        </form>
      </div>
      <datalist id="order-campaigns">{names.map((n) => <option key={n} value={n} />)}</datalist>
      <div className="card tablewrap">
        {!orders?.length ? (
          <p className="muted">No orders here.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Date</th><th>Order</th><th>Channel</th><th>Buyer</th><th>Status</th>
                {money ? <><th style={{ textAlign: "right" }}>Sale</th><th style={{ textAlign: "right" }}>Profit</th></> : <th style={{ textAlign: "right" }}>To collect</th>}
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => {
                const p = profit.get(o.id);
                const rts = ["refused", "failed_delivery", "unclaimed", "returned_to_seller"].includes(o.status);
                return (
                  <tr key={o.id}>
                    <td className="small muted" style={{ whiteSpace: "nowrap" }}>{o.order_date}</td>
                    <td>{o.external_ref}{o.tracking_number && <div className="small muted">{o.courier ? `${o.courier} · ` : ""}{o.tracking_number}</div>}
                      {tags && (canTag
                        ? <TagForm businessId={business.id} orderId={o.id} orderRef={o.external_ref ?? "this order"} campaign={tags.get(o.id) ?? null} />
                        : tags.get(o.id) && <div className="small muted">Campaign: {tags.get(o.id)}</div>)}
                    </td>
                    <td className="small">{CHANNEL[o.channel] ?? o.channel}</td>
                    <td className="small">{o.customer_name}{o.city && <div className="muted">{o.city}</div>}</td>
                    <td><span className={`pill${rts ? " bad" : ""}`}>{STATUS_LABEL[o.status as OrderStatus] ?? o.status}</span></td>
                    {money ? (
                      <>
                        <td style={{ textAlign: "right" }}>{p ? formatPeso(p.revenue) : ""}</td>
                        <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                          {p && <span className={p.contribution >= 0 ? "good" : "bad"}>{formatPeso(p.contribution)}</span>}
                          {p && <div className="small muted">{p.confidence === "verified" ? "✓ Verified" : "Estimated"}</div>}
                        </td>
                      </>
                    ) : (
                      <td style={{ textAlign: "right" }}>{["cancelled", "returned_to_seller", "refused", "unclaimed"].includes(o.status) || !o.collect_amount_centavos ? <span className="muted">—</span> : formatPeso(o.collect_amount_centavos)}</td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      {pages > 1 && (
        <div className="row">
          {page > 1 && <Link className="btn small" href={link({ page: page - 1 })}>← {stale ? "Older" : "Newer"}</Link>}
          <span className="small muted">Page {page} of {pages}</span>
          {page < pages && <Link className="btn small" href={link({ page: page + 1 })}>{stale ? "Newer" : "Older"} →</Link>}
        </div>
      )}
      {money && (
        <p className="small muted">
          <b>Verified</b> = proven by a courier remittance or payout report. <b>Estimated</b> = uses your estimate rules
          (Settings) for fees, returns and orders still on the way.
        </p>
      )}
    </div>
  );
}
