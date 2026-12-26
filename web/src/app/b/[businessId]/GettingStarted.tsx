import Link from "next/link";
import { cookies } from "next/headers";
import { HideChecklistButton } from "./GettingStartedHide";
import type { requireMembership } from "@/lib/auth";
import { buildChecklist } from "@/lib/checklist";
import { SAMPLE_SKUS } from "@/lib/sampleShop";
import { readShipDetails, SHIP_COLS, type ShipRow } from "@/lib/shipDetails";

type Db = Awaited<ReturnType<typeof requireMembership>>["supabase"];

export const checklistCookie = (businessId: string) => `vchk_${businessId}`;

/** "Getting started" for the owner and admins of a new business. Steps tick from real data; sample data never counts. */
export async function GettingStarted({ supabase, businessId }: { supabase: Db; businessId: string }) {
  if ((await cookies()).get(checklistCookie(businessId))?.value === "hidden") return null;

  const [encoded, ownOrderFile, payout, sample, products, members, invites, ship] = await Promise.all([
    supabase.from("orders").select("id").eq("business_id", businessId).is("import_id", null).limit(1),
    supabase.from("data_imports").select("id").eq("business_id", businessId).eq("kind", "orders").eq("is_sample", false).limit(1),
    supabase.from("data_imports").select("id").eq("business_id", businessId).eq("kind", "settlement").eq("is_sample", false).limit(1),
    supabase.from("data_imports").select("id").eq("business_id", businessId).eq("is_sample", true).limit(1),
    // Costs are closed to direct reads; this function shows them to people who may see money.
    supabase.rpc("products_with_costs", { p_business_id: businessId }),
    supabase.from("business_members").select("user_id", { count: "exact", head: true }).eq("business_id", businessId),
    supabase.from("business_invites").select("id", { count: "exact", head: true })
      .eq("business_id", businessId).is("accepted_at", null).gt("expires_at", new Date().toISOString()),
    supabase.from("businesses").select(SHIP_COLS).eq("id", businessId).maybeSingle<ShipRow>(),
  ]);

  const hasSample = (sample.data ?? []).length > 0;
  const own = ((products.data ?? []) as { sku: string | null; unit_cost_centavos: number; is_active: boolean }[])
    .filter((p) => p.is_active && !(hasSample && p.sku && SAMPLE_SKUS.includes(p.sku)));
  const c = buildChecklist({
    hasOrders: (encoded.data ?? []).length > 0 || (ownOrderFile.data ?? []).length > 0,
    products: own.length,
    productsMissingCost: own.filter((p) => Number(p.unit_cost_centavos) === 0).length,
    hasPayoutReport: (payout.data ?? []).length > 0,
    hasShipDetails: ship.error ? null : readShipDetails(ship.data) !== null,
    teamSize: members.count ?? 1,
    openInvites: invites.count ?? 0,
  });
  if (c.allDone) return null;
  const base = `/b/${businessId}`;

  return (
    <section className="section lilac checklist" aria-label="Getting started">
      <div className="section-h">
        <h2>Getting started · {c.doneCount} of {c.total} done</h2>
        <HideChecklistButton businessId={businessId} />
      </div>
      <div className="section-body">
        <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={c.total} aria-valuenow={c.doneCount}>
          <span style={{ width: `${(c.doneCount / c.total) * 100}%` }} />
        </div>
        <ol className="steps">
          {c.steps.map((s, n) => (
            <li key={s.key} className={s.done ? "done" : undefined}>
              <span className="step-mark" aria-hidden>{s.done ? "✓" : n + 1}</span>
              <div>
                <div className="step-title">{s.title}{s.done && <span className="sr-only"> (done)</span>}</div>
                {!s.done && <div className="small muted">{s.detail}</div>}
              </div>
              {!s.done && (
                <Link className={`btn small${c.next?.key === s.key ? " pri" : ""}`} href={`${base}${s.href}`}>{s.cta}</Link>
              )}
            </li>
          ))}
        </ol>
        <p className="small" style={{ marginTop: 10 }}>
          After each step, your <Link href={`${base}/audit`}>Profit Leak Audit</Link> gets more exact.
        </p>
      </div>
    </section>
  );
}
