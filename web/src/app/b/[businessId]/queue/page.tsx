import type { Metadata } from "next";
import Link from "next/link";
import { audiencesFor, requireMembership } from "@/lib/auth";
import { SHIP_DAYS } from "@/lib/attention";
import { RTS_STATUSES } from "@/lib/orderFlow";
import { buildQueue, leftToDo, type QueueOrder } from "@/lib/queue";
import { stockSummary, type StockProduct } from "@/lib/stock";

export const metadata: Metadata = { title: "My queue" };

const RECENT_DAYS = 45; // same as the Orders board

/** Today in Manila and the start of the board's 45-day window (reading the clock is kept out of the component). */
function dates() {
  const ymd = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
  return { today: ymd(new Date()), since: ymd(new Date(Date.now() - RECENT_DAYS * 86_400_000)) };
}

export default async function MyQueue({ params }: PageProps<"/b/[businessId]/queue">) {
  const { businessId } = await params;
  const { supabase, user, role, business } = await requireMembership(businessId);
  const base = `/b/${business.id}`;
  const { today, since } = dates();

  // Everything at once. Nothing here shows money, so every role may see it.
  const [open, back, codCards, feed, stockRead] = await Promise.all([
    supabase.from("orders").select("id, external_ref, customer_name, order_date, status, packing_photo_path")
      .eq("business_id", business.id).in("status", ["pending", "confirmed"]).order("order_date").limit(300),
    supabase.from("orders").select("id", { count: "exact", head: true }).eq("business_id", business.id)
      .in("status", [...RTS_STATUSES]).is("returned_at", null).is("return_condition", null).gte("order_date", since),
    supabase.from("ai_actions").select("ref_id").eq("business_id", business.id)
      .eq("status", "needs_ok").eq("kind", "cod_confirm").limit(300),
    supabase.from("ai_actions").select("id", { count: "exact", head: true }).eq("business_id", business.id)
      .eq("status", "needs_ok").neq("kind", "cod_confirm").in("audience", audiencesFor(role)),
    supabase.from("products").select("id, name, sku, stock_tracked, stock_on_hand, low_stock_at")
      .eq("business_id", business.id).eq("is_active", true).eq("stock_tracked", true).limit(2000),
  ]);

  if (open.error) {
    return (
      <div className="stack">
        <h1 style={{ margin: 0 }}>My queue</h1>
        <p className="notice error" role="alert">Could not load today&apos;s work. Refresh the page to try again.</p>
      </div>
    );
  }

  const steps = buildQueue({
    open: (open.data ?? []) as QueueOrder[],
    waitingForYes: new Set((codCards.data ?? []).map((c) => c.ref_id as string)),
    comingBack: back.count ?? 0,
    stock: stockRead.error ? undefined : stockSummary((stockRead.data ?? []) as StockProduct[]),
    feedWaiting: feed.count ?? 0,
    today,
    shipDays: SHIP_DAYS,
  });
  const left = leftToDo(steps);
  const first = String(user.user_metadata?.full_name ?? user.user_metadata?.name ?? "").split(" ")[0];

  return (
    <div className="stack">
      <div>
        <h1 style={{ margin: 0 }}>My queue</h1>
        <p className="muted small" style={{ margin: "4px 0 0" }}>
          {left === 0
            ? `All clear${first ? `, ${first}` : ""}. Nothing waiting right now. 🎉`
            : `${left} ${left === 1 ? "thing" : "things"} to do today, from top to bottom.`}
        </p>
      </div>
      <ol className="queue">
        {steps.map((s, n) => (
          <li key={s.key} className={`card queue-step${s.count === 0 ? " done" : ""}`}>
            <div className="row between" style={{ gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: 17 }}>
                <span className="queue-num" aria-hidden>{s.count === 0 ? "✓" : n + 1}</span>
                {s.title}
              </h2>
              <span className={`pill${s.count === 0 ? " good" : " brand"}`}>{s.count === 0 ? "Done" : s.count}</span>
            </div>
            <p className="small muted" style={{ margin: "6px 0 0" }}>{s.count === 0 ? "Nothing waiting." : s.help}</p>
            {s.lines.length > 0 && (
              <ul className="small queue-lines">
                {s.lines.map((l) => (
                  <li key={l.id} className={l.late ? "late" : undefined}>
                    {l.label}
                    {l.note && <span className="muted"> · {l.note}</span>}
                  </li>
                ))}
                {s.count > s.lines.length && <li className="muted">and {s.count - s.lines.length} more</li>}
              </ul>
            )}
            {s.count > 0 && <Link className="btn small pri" href={`${base}${s.href}`} style={{ marginTop: 10 }}>{s.cta}</Link>}
          </li>
        ))}
      </ol>
    </div>
  );
}
