import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireMembership, ROLE_LABEL, type Role } from "@/lib/auth";

export const metadata: Metadata = { title: "Activity log" };

const TABLES: Record<string, string> = {
  businesses: "Business settings",
  business_members: "Team",
  business_invites: "Invite",
  products: "Product",
  orders: "Order",
  order_items: "Order item",
  ad_spend: "Ad spend",
  expenses: "Expense",
  data_imports: "Import",
};

type Log = { id: number; actor_id: string | null; table_name: string; action: string; old_data: Record<string, unknown> | null; new_data: Record<string, unknown> | null; created_at: string };

function describe(l: Log, names: Map<string, string>) {
  const d = (l.new_data ?? l.old_data ?? {}) as Record<string, unknown>;
  const who = typeof d.user_id === "string" ? names.get(d.user_id) ?? "someone" : "";
  switch (l.table_name) {
    case "business_invites":
      return l.action === "insert" ? `Invited ${d.email} as ${ROLE_LABEL[d.role as Role] ?? d.role}`
        : l.action === "delete" ? `Cancelled invite for ${d.email}`
        : `Invite for ${d.email} was accepted`;
    case "business_members":
      if (l.action === "insert") return `${who} joined as ${ROLE_LABEL[d.role as Role] ?? d.role}`;
      if (l.action === "delete") return `${who} was removed`;
      return `${who}'s role changed from ${ROLE_LABEL[l.old_data?.role as Role] ?? l.old_data?.role} to ${ROLE_LABEL[d.role as Role] ?? d.role}`;
    case "businesses":
      return l.action === "insert" ? "Business created" : "Business settings changed";
    default:
      return `${TABLES[l.table_name] ?? l.table_name} ${l.action === "insert" ? "added" : l.action === "delete" ? "deleted" : "changed"}`;
  }
}

export default async function ActivityPage({ params }: PageProps<"/b/[businessId]/activity">) {
  const { businessId } = await params;
  const { supabase, role, business } = await requireMembership(businessId);
  if (role !== "owner" && role !== "admin") redirect(`/b/${business.id}`);

  const [{ data: logs }, { data: team }] = await Promise.all([
    supabase
      .from("audit_logs")
      .select("id, actor_id, table_name, action, old_data, new_data, created_at")
      .eq("business_id", business.id)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase.rpc("team_members", { p_business_id: business.id }),
  ]);
  const names = new Map<string, string>(
    (team ?? []).map((m: { user_id: string; full_name: string | null; email: string | null }) => [m.user_id, m.full_name || m.email || "Someone"]),
  );

  return (
    <div className="stack">
      <h1>Activity log</h1>
      <p className="muted">Every change in this business, who made it and when. Nobody can edit or delete this list.</p>
      <div className="card tablewrap">
        {!logs?.length ? (
          <p className="muted">Nothing yet.</p>
        ) : (
          <table>
            <thead><tr><th>When</th><th>Who</th><th>What</th></tr></thead>
            <tbody>
              {(logs as Log[]).map((l) => (
                <tr key={l.id}>
                  <td className="small muted" style={{ whiteSpace: "nowrap" }}>
                    {new Date(l.created_at).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" })}
                  </td>
                  <td>{l.actor_id ? names.get(l.actor_id) ?? "Former member" : "System"}</td>
                  <td>{describe(l, names)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
