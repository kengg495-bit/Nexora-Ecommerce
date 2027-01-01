import type { SupabaseClient } from "@supabase/supabase-js";
import { cleanCampaign } from "./adsAnalyst.ts";

/** Campaign names used lately, to pick from while tagging. Names from ad spend only for roles that see money. */
export async function campaignNames(supabase: SupabaseClient, businessId: string, money: boolean): Promise<string[]> {
  const [orders, ads] = await Promise.all([
    supabase.from("orders").select("campaign").eq("business_id", businessId).not("campaign", "is", null)
      .order("order_date", { ascending: false }).limit(300),
    money
      ? supabase.from("ad_spend").select("campaign_name").eq("business_id", businessId).not("campaign_name", "is", null)
        .order("spend_date", { ascending: false }).limit(300)
      : Promise.resolve({ data: [] as { campaign_name: string }[] }),
  ]);
  const names = new Map<string, string>();
  for (const v of [...(ads.data ?? []).map((a) => a.campaign_name), ...(orders.data ?? []).map((o) => o.campaign)]) {
    const name = cleanCampaign(v);
    if (name && !names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
  }
  return [...names.values()].slice(0, 50);
}
