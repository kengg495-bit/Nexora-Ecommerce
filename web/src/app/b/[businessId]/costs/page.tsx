import type { Metadata } from "next";
import Link from "next/link";
import { AdSpendForm, DeleteCostButton, ExpenseForm } from "./CostForms";
import { CAN_WRITE, requireMembership, SEES_MONEY } from "@/lib/auth";
import { formatPeso } from "@/lib/money";
import { ADS_DAYS } from "@/lib/dataHealth";
import { manilaDaysAgo, resolveRange } from "@/lib/period";

export const metadata: Metadata = { title: "Ads and expenses" };

export default async function CostsPage({ params, searchParams }: PageProps<"/b/[businessId]/costs">) {
  const { businessId } = await params;
  const { supabase, role, business } = await requireMembership(businessId);
  const money = SEES_MONEY.includes(role);
  const canAdd = CAN_WRITE.includes(role);
  const canManage = role === "owner" || role === "admin";
  const noCampaign = money && (await searchParams).ads === "no-campaign"; // the link from Data health
  const today = resolveRange("7d").to;

  let adsQuery = supabase.from("ad_spend").select("id, spend_date, platform, campaign_name, amount_centavos, source")
    .eq("business_id", business.id);
  if (noCampaign) adsQuery = adsQuery.is("campaign_name", null).gte("spend_date", manilaDaysAgo(ADS_DAYS));
  const [{ data: expenses }, { data: ads, error: adsError }] = await Promise.all([
    supabase.from("expenses").select("id, expense_date, category, description, amount_centavos, data_confidence")
      .eq("business_id", business.id).order("expense_date", { ascending: false }).limit(100),
    money
      ? adsQuery.order("spend_date", { ascending: false }).limit(100)
      : Promise.resolve({ error: null, data: [] as { id: string; spend_date: string; platform: string; campaign_name: string | null; amount_centavos: number; source: string | null }[] }),
  ]);

  return (
    <div className="stack">
      <h1>{money ? "Ads and expenses" : "Expenses"}</h1>
      <p className="muted">These are subtracted from profit on the dates you give. Product costs and shipping are counted per order, so do not add them here.</p>

      {money && (
        <div className="card stack">
          <h2>Ad spend</h2>
          {canManage && <AdSpendForm businessId={business.id} today={today} />}
          <p className="small muted">Faster: upload the daily export from Meta or TikTok Ads on the Upload page. See what each campaign earns in <Link href={`/b/${business.id}/ads`}>Ads Analyst</Link>.</p>
          {noCampaign && (
            <p className="notice">
              Showing only ad spend with no campaign name from the last {ADS_DAYS} days. <Link href={`/b/${business.id}/costs`}>Show all</Link>
            </p>
          )}
          <div className="tablewrap">
            <table>
              <thead><tr><th>Date</th><th>Platform</th><th>Campaign</th><th style={{ textAlign: "right" }}>Amount</th>{canManage && <th aria-label="Actions" />}</tr></thead>
              <tbody>
                {(ads ?? []).map((a) => (
                  <tr key={a.id}>
                    <td className="small muted">{a.spend_date}</td><td>{a.platform}</td><td>{a.campaign_name}</td>
                    <td style={{ textAlign: "right" }}>{formatPeso(a.amount_centavos)}</td>
                    {canManage && <td><DeleteCostButton businessId={business.id} table="ad_spend" id={a.id} /></td>}
                  </tr>
                ))}
              </tbody>
            </table>
            {adsError && <p className="notice error">Could not load ad spend. Reload the page to try again.</p>}
            {!adsError && !ads?.length && <p className="muted small">{noCampaign ? "All of it has a campaign name." : "No ad spend yet."}</p>}
          </div>
        </div>
      )}

      <div className="card stack">
        <h2>Other expenses</h2>
        {canAdd && <ExpenseForm businessId={business.id} today={today} />}
        <div className="tablewrap">
          <table>
            <thead><tr><th>Date</th><th>Type</th><th>What for</th><th style={{ textAlign: "right" }}>Amount</th>{canManage && <th aria-label="Actions" />}</tr></thead>
            <tbody>
              {(expenses ?? []).map((e) => (
                <tr key={e.id}>
                  <td className="small muted">{e.expense_date}</td><td>{e.category}</td>
                  <td>{e.description}{e.data_confidence === "verified" && <span className="small muted"> · receipt</span>}</td>
                  <td style={{ textAlign: "right" }}>{formatPeso(e.amount_centavos)}</td>
                  {canManage && <td><DeleteCostButton businessId={business.id} table="expenses" id={e.id} /></td>}
                </tr>
              ))}
            </tbody>
          </table>
          {!expenses?.length && <p className="muted small">No expenses yet.</p>}
        </div>
      </div>
    </div>
  );
}
