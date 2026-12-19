import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ImportWizard } from "./ImportWizard";
import { requireMembership } from "@/lib/auth";
import { agentMode } from "@/lib/ai/runner";

export const metadata: Metadata = { title: "Upload files" };

const KIND_LABEL: Record<string, string> = {
  orders: "Orders",
  settlement: "Courier / payout report",
  products: "Products",
  ad_spend: "Ad spend",
};

export default async function ImportPage({ params }: PageProps<"/b/[businessId]/import">) {
  const { businessId } = await params;
  const { supabase, role, business } = await requireMembership(businessId);
  if (role === "viewer" || role === "partner") redirect(`/b/${business.id}`);

  const [{ data: history }, moveIn] = await Promise.all([
    supabase
      .from("data_imports")
      .select("id, kind, file_name, source_label, status, row_count, success_count, error_count, created_at")
      .eq("business_id", business.id)
      .order("created_at", { ascending: false })
      .limit(15),
    agentMode(supabase, business.id, "move_in"),
  ]);

  return (
    <div className="stack">
      <h1>Upload files</h1>
      <p className="muted">
        Export your orders from Shopee, TikTok Shop or Lazada, or use your own sheet. Then add the courier remittance
        report so Verity can tell <b>verified</b> money from <b>estimates</b>. Uploading the same file again updates it,
        it does not double count.
      </p>
      <ImportWizard businessId={business.id} canImportAds={role === "owner" || role === "admin"} moveInOn={moveIn !== "off"} />
      {history && history.length > 0 && (
        <div className="card tablewrap">
          <h2>Recent uploads</h2>
          <table>
            <thead><tr><th>When</th><th>Type</th><th>File</th><th>Rows</th><th>Skipped</th></tr></thead>
            <tbody>
              {history.map((h) => (
                <tr key={h.id}>
                  <td className="small muted" style={{ whiteSpace: "nowrap" }}>
                    {new Date(h.created_at).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" })}
                  </td>
                  <td>{KIND_LABEL[h.kind] ?? h.kind}</td>
                  <td>{h.file_name}{h.status === "failed" && <span className="bad small"> · stopped</span>}</td>
                  <td>{h.row_count.toLocaleString()}</td>
                  <td className={h.error_count ? "bad" : "muted"}>{h.error_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
