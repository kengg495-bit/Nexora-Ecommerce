import Link from "next/link";
import { Logo } from "@/components/Logo";
import { SideNav, type NavItem } from "@/components/SideNav";
import { signOut } from "@/app/(auth)/actions";
import { CAN_WRITE, requireMembership, ROLE_LABEL, SEES_MONEY } from "@/lib/auth";

export default async function BusinessLayout({ children, params }: LayoutProps<"/b/[businessId]">) {
  const { businessId } = await params;
  const { user, role, business, list } = await requireMembership(businessId);
  const base = `/b/${business.id}`;
  const money = SEES_MONEY.includes(role);
  const items: NavItem[] = [
    { href: base, label: money ? "Profit" : "Home", icon: "home" },
    ...(CAN_WRITE.includes(role) ? [{ href: `${base}/import`, label: "Upload files", icon: "upload" }] : []),
    ...(CAN_WRITE.includes(role) ? [{ href: `${base}/orders/new`, label: "Encode an order", icon: "encode", section: "Sell" }] : []),
    { href: `${base}/orders`, label: "Orders", icon: "orders", section: "Sell" },
    { href: `${base}/products`, label: "Products", icon: "products", section: "Sell" },
    { href: `${base}/costs`, label: money ? "Ads and expenses" : "Expenses", icon: "costs", section: "Money" },
    { href: `${base}/team`, label: "Team", icon: "team", section: "Business" },
    { href: `${base}/settings`, label: "Settings", icon: "settings", section: "Business" },
  ];
  if (role === "owner" || role === "admin") {
    items.push({ href: `${base}/activity`, label: "Activity log", icon: "activity", section: "Business" });
  }

  return (
    <div className="shell">
      <nav className="side" aria-label="Business">
        <Logo href="/businesses" />
        <div className="bizname">
          {business.name}
          <div className="small muted" style={{ fontWeight: 400 }}>{ROLE_LABEL[role]}</div>
        </div>
        <SideNav items={items} />
        <div className="side-foot">
          <span className="email">{user.email}</span>
          {list.length > 1 && <Link href="/businesses">Switch business</Link>}
          <Link href="/account/password">Password</Link>
          <form action={signOut}>
            <button type="submit">Log out</button>
          </form>
        </div>
      </nav>
      <main className="main">{children}</main>
    </div>
  );
}
