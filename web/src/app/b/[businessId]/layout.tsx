import Link from "next/link";
import { AppTopbar } from "@/components/AppTopbar";
import { SideNav } from "@/components/SideNav";
import { CAN_WRITE, requireMembership, ROLE_LABEL, SEES_MONEY } from "@/lib/auth";

export default async function BusinessLayout({ children, params }: LayoutProps<"/b/[businessId]">) {
  const { businessId } = await params;
  const { user, role, business, list } = await requireMembership(businessId);
  const base = `/b/${business.id}`;
  const money = SEES_MONEY.includes(role);
  const items = [
    { href: base, label: money ? "Profit" : "Home" },
    ...(CAN_WRITE.includes(role) ? [{ href: `${base}/import`, label: "Upload files" }] : []),
    { href: `${base}/orders`, label: "Orders" },
    { href: `${base}/products`, label: "Products" },
    { href: `${base}/costs`, label: money ? "Ads and expenses" : "Expenses" },
    { href: `${base}/team`, label: "Team" },
    { href: `${base}/settings`, label: "Settings" },
  ];
  if (role === "owner" || role === "admin") items.push({ href: `${base}/activity`, label: "Activity log" });

  return (
    <>
      <AppTopbar email={user.email} />
      <div className="shell">
        <nav className="side" aria-label="Business">
          <div className="bizname">
            {business.name}
            <div className="small muted">{ROLE_LABEL[role]}</div>
          </div>
          <SideNav items={items} />
          {list.length > 1 && (
            <Link href="/businesses" className="small">Switch business</Link>
          )}
        </nav>
        <main className="main">{children}</main>
      </div>
    </>
  );
}
