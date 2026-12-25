import { HelpTip } from "../HelpTip";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ClaimButtons } from "./ClaimForms";
import { CopyText } from "../ai/AiForms";
import { requireMembership, SEES_MONEY, SETS_COSTS } from "@/lib/auth";
import { formatPeso } from "@/lib/money";
import {
  claimMessage, claimTo, KIND_HELP, KIND_LABEL, recoveryTotals, STATUS_LABEL, type RecoveryCase,
} from "@/lib/profit/recovery";

export const metadata: Metadata = { title: "Money recovery" };

type Unmatched = {
  ref: string; source: string | null; settled_on: string | null;
  settled_amount_centavos: number | null; collection_fee_centavos: number | null;
};

const TABS = [
  { key: "todo", label: "To do" },
  { key: "filed", label: "Filed" },
  { key: "done", label: "Done" },
] as const;

const fmtDate = (iso: string | null) =>
  iso ? new Date(`${iso.slice(0, 10)}T00:00:00+08:00`).toLocaleDateString("en-PH", { month: "short", day: "numeric", timeZone: "Asia/Manila" }) : "";

export default async function RecoveryPage({ params, searchParams }: PageProps<"/b/[businessId]/recovery">) {
  const { businessId } = await params;
  const sp = await searchParams;
  const { supabase, role, business } = await requireMembership(businessId);
  const base = `/b/${business.id}`;
  if (!SEES_MONEY.includes(role)) redirect(base);
  const canAct = SETS_COSTS.includes(role);
  const tab = TABS.find((t) => t.key === sp.show)?.key ?? "todo";

  const [{ data, error }, { data: wonRows }, { data: unmatchedRows }] = await Promise.all([
    supabase.rpc("recovery_cases", { p_business_id: business.id }),
    // Won claims stay counted even after the order is settled and leaves the cases list.
    supabase.from("recovery_claims").select("amount_centavos").eq("business_id", business.id).eq("status", "won").limit(5000),
    // Report lines with no order (empty until the matching SQL is in the database).
    supabase.rpc("recovery_unmatched_lines", { p_business_id: business.id }),
  ]);
  const unmatched = (unmatchedRows ?? []) as Unmatched[];
  const missing = error && (error.code === "PGRST202" || error.code === "42883");
  if (error && !missing) {
    return (
      <div className="stack">
        <h1>Money recovery</h1>
        <p className="notice error" role="alert">Could not load the cases right now. Refresh the page to try again.</p>
      </div>
    );
  }
  if (error) {
    // The Money recovery SQL is not in this database yet.
    return (
      <div className="stack">
        <h1>Money recovery</h1>
        <p className="notice warn">
          Money recovery is not switched on in the database yet. The owner runs one SQL file in Supabase
          (supabase/migrations/20261220000001_money_recovery.sql), then this page works.
        </p>
      </div>
    );
  }
  const cases = (data ?? []) as RecoveryCase[];
  const totals = recoveryTotals(cases);
  const wonBack = (wonRows ?? []).reduce((t, r) => t + Number(r.amount_centavos), 0);
  const shown = cases.filter((c) =>
    tab === "todo" ? !c.claim_status : tab === "filed" ? c.claim_status === "filed" : c.claim_status && c.claim_status !== "filed",
  );
  const count = (key: string) =>
    key === "todo" ? totals.toDoCount : key === "filed" ? totals.filedCount : cases.length - totals.toDoCount - totals.filedCount;

  return (
    <div className="stack">
      <div>
        <h1>Money recovery</h1>
        <p className="muted">
          Money couriers and platforms still owe you, found from your orders and remittance reports. Copy the claim
          message, send it to them, and record what they said. Verity never sends anything by itself.
        </p>
      </div>
      <HelpTip page="recovery" />

      <div className="metrics">
        <div className="metric">
          <div className="muted">You can still claim</div>
          <div className="value good">{formatPeso(totals.toDoCentavos, { whole: true })}</div>
          <div className="small muted">{totals.toDoCount} {totals.toDoCount === 1 ? "case" : "cases"} not filed yet</div>
        </div>
        <div className="metric">
          <div className="muted">Filed, waiting for a reply</div>
          <div className="value">{formatPeso(totals.filedCentavos, { whole: true })}</div>
          <div className="small muted">{totals.filedCount} {totals.filedCount === 1 ? "claim" : "claims"}</div>
        </div>
        <div className="metric">
          <div className="muted">Won back</div>
          <div className="value">{formatPeso(wonBack, { whole: true })}</div>
          <div className="small muted">Money you recorded as received</div>
        </div>
      </div>

      <nav className="row" aria-label="Show">
        {TABS.map((t) => (
          <Link key={t.key} href={`${base}/recovery?show=${t.key}`} className={`btn small${t.key === tab ? " pri" : ""}`}
            aria-current={t.key === tab ? "page" : undefined}>
            {t.label} · {count(t.key)}
          </Link>
        ))}
      </nav>

      {shown.length === 0 ? (
        <div className="card">
          <p className="muted">
            {tab === "todo"
              ? "Nothing to claim right now. Upload the latest courier remittance report so Verity can check again."
              : "Nothing here yet."}
          </p>
          {tab === "todo" && canAct && <Link className="btn small" href={`${base}/import`}>Upload a report</Link>}
        </div>
      ) : (
        shown.map((c) => (
          <section key={`${c.order_id}-${c.kind}`} className="card stack" style={{ gap: 10 }}>
            <div className="row between" style={{ alignItems: "start" }}>
              <div>
                <div className="row" style={{ gap: 8 }}>
                  <b>{KIND_LABEL[c.kind]}</b>
                  {c.claim_status && <span className={`pill${c.claim_status === "won" ? " good" : c.claim_status === "filed" ? " warn" : ""}`}>{STATUS_LABEL[c.claim_status]}</span>}
                </div>
                <div className="small muted">
                  {c.external_ref ? `Order ${c.external_ref}` : "Order"} · {fmtDate(c.order_date)}
                  {c.customer_name ? ` · ${c.customer_name}` : ""}
                  {c.tracking_number ? ` · tracking ${c.tracking_number}` : ""} · claim from <b>{claimTo(c)}</b>
                </div>
                <div className="small muted">{KIND_HELP[c.kind]}</div>
                {c.claim_note && <div className="small">Note: {c.claim_note}</div>}
              </div>
              <div style={{ fontSize: 22, fontWeight: 700, whiteSpace: "nowrap" }} className={c.claim_status === "won" ? "good" : undefined}>
                {formatPeso(c.claim_status === "won" ? (c.claim_amount_centavos ?? c.amount_centavos) : c.amount_centavos)}
              </div>
            </div>
            {!c.claim_status && (
              <details>
                <summary className="small">See the claim message</summary>
                <pre className="small" style={{ whiteSpace: "pre-wrap", background: "var(--panel2)", padding: 12, borderRadius: 8 }}>
                  {claimMessage(c, business.name)}
                </pre>
              </details>
            )}
            <div className="row">
              {!c.claim_status && <CopyText text={claimMessage(c, business.name)} label="Copy claim message" />}
              <Link className="btn small" href={`${base}/orders?q=${encodeURIComponent(c.external_ref ?? "")}`}>Open order</Link>
            </div>
            {canAct && (
              <ClaimButtons businessId={business.id} orderId={c.order_id} kind={c.kind} status={c.claim_status}
                amountCentavos={Number(c.amount_centavos)} />
            )}
          </section>
        ))
      )}

      {unmatched.length > 0 && (
        <details className="card">
          <summary><b>Report lines with no matching order · {unmatched.length}</b></summary>
          <p className="small muted">
            These lines are in a remittance or payout report, but no order has that number or tracking number. Upload the
            missing orders, or check with the courier: it may be someone else&apos;s parcel, or money paid to you twice.
          </p>
          <div className="tablewrap">
            <table>
              <thead><tr><th>Number or tracking</th><th>Report</th><th>Paid on</th><th style={{ textAlign: "right" }}>Amount</th><th style={{ textAlign: "right" }}>Fee</th></tr></thead>
              <tbody>
                {unmatched.map((u, i) => (
                  <tr key={`${u.ref}-${i}`}>
                    <td>{u.ref}</td>
                    <td>{u.source ?? "—"}</td>
                    <td>{u.settled_on ? fmtDate(u.settled_on) : "—"}</td>
                    <td style={{ textAlign: "right" }}>{u.settled_amount_centavos === null ? "—" : formatPeso(u.settled_amount_centavos)}</td>
                    <td style={{ textAlign: "right" }}>{u.collection_fee_centavos === null ? "—" : formatPeso(u.collection_fee_centavos)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}

      <p className="small muted">
        Each courier and platform has its own claim window, often a few weeks. File early and keep the proof of
        delivery, the remittance report and photos of returns.
      </p>
    </div>
  );
}
