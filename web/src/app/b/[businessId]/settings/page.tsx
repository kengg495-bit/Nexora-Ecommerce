import type { Metadata } from "next";
import { DeleteBusinessForm, SettingsForm } from "./SettingsForms";
import { requireMembership } from "@/lib/auth";
import { bandLabel, channelLabel } from "@/lib/options";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage({ params }: PageProps<"/b/[businessId]/settings">) {
  const { businessId } = await params;
  const { role, business } = await requireMembership(businessId);
  const canEdit = role === "owner" || role === "admin";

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
