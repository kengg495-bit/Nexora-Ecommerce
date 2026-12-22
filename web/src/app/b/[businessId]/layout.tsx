import Link from "next/link";
import { Logo } from "@/components/Logo";
import { SideNav, type NavItem } from "@/components/SideNav";
import { SearchPalette } from "@/components/SearchPalette";
import { SampleBanner } from "./SampleShop";
import { signOut } from "@/app/(auth)/actions";
import { CAN_WRITE, JOB_LABEL, MANAGES, requireMembership, ROLE_LABEL, SEES_MONEY } from "@/lib/auth";

export default async function BusinessLayout({ children, params }: LayoutProps<"/b/[businessId]">) {
  const { businessId } = await params;
  const { supabase, user, role, job, business, list } = await requireMembership(businessId);
  const base = `/b/${business.id}`;
  const money = SEES_MONEY.includes(role);
  const manager = MANAGES.includes(role);
  const creative = role === "staff" && job === "creative";
  const writes = CAN_WRITE.includes(role);
  const [{ count: waiting }, sampleRead] = await Promise.all([
    supabase
      .from("ai_actions")
      .select("id", { count: "exact", head: true })
      .eq("business_id", business.id)
      .eq("status", "needs_ok"),
    // Sample shop data in this business? (Fails quietly before the sample shop SQL is run.)
    supabase.from("data_imports").select("id").eq("business_id", business.id).eq("is_sample", true).limit(1),
  ]);
  const hasSample = !sampleRead.error && (sampleRead.data ?? []).length > 0;

  const items: NavItem[] = [
    { href: base, label: money ? "Profit" : "Home", icon: "home" },
    ...(writes && !creative ? [{ href: `${base}/import`, label: "Upload files", icon: "upload" }] : []),
    ...(!creative ? [{ href: `${base}/queue`, label: "My queue", icon: "queue", section: "Sell" }] : []),
    ...(writes && !creative ? [{ href: `${base}/orders/new`, label: "Encode an order", icon: "encode", section: "Sell" }] : []),
    ...(!creative ? [{ href: `${base}/orders/board`, label: "Orders board", icon: "board", section: "Sell" }] : []),
    ...(!creative ? [{ href: `${base}/orders`, label: "Orders", icon: "orders", section: "Sell" }] : []),
    { href: `${base}/products`, label: "Products", icon: "products", section: "Sell" },
    ...(!creative ? [{ href: `${base}/stock`, label: "Stock", icon: "stock", section: "Sell" }] : []),
    ...(money ? [{ href: `${base}/audit`, label: "Profit Leak Audit", icon: "audit", section: "Money" }] : []),
    ...(money ? [{ href: `${base}/profit-guard`, label: "Profit Guard", icon: "guard", section: "Money" }] : []),
    ...(money ? [{ href: `${base}/cash-flow`, label: "Cash flow", icon: "cash", section: "Money" }] : []),
    ...(money ? [{ href: `${base}/recovery`, label: "Money recovery", icon: "recover", section: "Money" }] : []),
    ...(!creative ? [{ href: `${base}/costs`, label: money ? "Ads and expenses" : "Expenses", icon: "costs", section: "Money" }] : []),
    { href: `${base}/ai`, label: "AI feed", icon: "ai", section: "AI helpers", count: waiting ?? 0 },
    ...(manager ? [{ href: `${base}/ai/settings`, label: "What the AI may do", icon: "settings", section: "AI helpers" }] : []),
    { href: `${base}/team`, label: "Team", icon: "team", section: "Business" },
    { href: `${base}/settings`, label: "Settings", icon: "settings", section: "Business" },
    ...(manager ? [{ href: `${base}/activity`, label: "Activity log", icon: "activity", section: "Business" }] : []),
  ];

  return (
    <div className="shell">
      <nav className="side" aria-label="Business">
        <Logo href="/businesses" />
        <div className="bizname">
          {business.name}
          <div className="small muted" style={{ fontWeight: 400 }}>{ROLE_LABEL[role]}{job && role === "staff" ? ` · ${JOB_LABEL[job]}` : ""}</div>
        </div>
        <SearchPalette businessId={business.id} pages={items.map(({ href, label, section }) => ({ href, label, section }))} />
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
      <main className="main">
        {hasSample && <SampleBanner businessId={business.id} canRemove={role === "owner" || role === "admin"} />}
        {children}
      </main>
    </div>
  );
}
