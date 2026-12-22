import type { Metadata } from "next";
import { DeleteBusinessForm, EstimateRulesForm, PlatformFeesForm, SettingsForm } from "./SettingsForms";
import { requireMembership, SEES_MONEY } from "@/lib/auth";
import { bandLabel, channelLabel } from "@/lib/options";
import type { PlatformFees } from "@/lib/platformFees";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage({ params }: PageProps<"/b/[businessId]/settings">) {
  const { businessId } = await params;
  const { supabase, role, business } = await requireMembership(businessId);
  const canEdit = role === "owner" || role === "admin";
  // Read separately so Settings still opens if the platform fee columns are not in the database yet.
  const { data: fees } = SEES_MONEY.includes(role)
    ? await supabase.from("businesses")
        .select("shopee_fee_bps, shopee_order_fee_centavos, tiktok_fee_bps, tiktok_order_fee_centavos")
        .eq("id", business.id).maybeSingle<PlatformFees>()
    : { data: null };

  return (
    <div className="stack">
      <h1>Settings</h1>
      {canEdit ? (
        <SettingsForm business={business} />
      ) : (
        <div className="card stack">
          <p><b>{business.name}</b></p>
          <p className="muted small">Sells: {business.category ?? "Not set"}</p>
          <p className="muted small">Channels: {business.channels.map(channelLabel).join(", ") || "Not set"}</p>
          <p className="muted small">Size: {bandLabel(business.monthly_orders_band)}</p>
          <p className="muted small">Only the owner or an admin can change these.</p>
        </div>
      )}
      {canEdit ? (
        <EstimateRulesForm businessId={business.id} fee={business.collection_fee_bps}
          delivery={business.est_delivery_rate_bps} rts={business.rts_fee_bps} />
      ) : (
        <div className="card stack">
          <h2>Estimate rules</h2>
          <p className="muted small">
            COD fee {business.collection_fee_bps / 100}% · delivered {business.est_delivery_rate_bps / 100}% · return
            shipping {business.rts_fee_bps / 100}% of forward shipping
          </p>
        </div>
      )}
      {fees && <PlatformFeesForm businessId={business.id} fees={fees} canEdit={canEdit} />}
      <div className="card stack">
        <h2>Plan</h2>
        <p>
          <span className="pill brand">{business.plan === "trial" ? "Free trial" : business.plan}</span>
          {business.trial_ends_at && business.plan === "trial" && (
            <span className="muted small"> until {new Date(business.trial_ends_at).toLocaleDateString("en-PH", { dateStyle: "medium" })}</span>
          )}
        </p>
        <p className="muted small">Paid plans and billing come in a later release.</p>
      </div>
      {role === "owner" && <DeleteBusinessForm businessId={business.id} name={business.name} />}
    </div>
  );
}
