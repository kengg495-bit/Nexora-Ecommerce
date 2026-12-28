import Link from "next/link";
import { cookies } from "next/headers";
import { Logo } from "@/components/Logo";
import { SideNav } from "@/components/SideNav";
import { SearchPalette } from "@/components/SearchPalette";
import { AllTools } from "@/components/AllTools";
import { OrdersTabs } from "@/components/OrdersTabs";
import { ViewAsBanner, ViewAsSelect } from "@/components/ViewAs";
import { viewValue } from "@/lib/viewAs";
import { RailFrame } from "@/components/RailFrame";
import { AiRail, type RailItem } from "./AiRail";
import type { ChatMessage } from "./TeamChat";
import { SampleBanner } from "./SampleShop";
import { signOut } from "@/app/(auth)/actions";
import { audiencesFor, CAN_WRITE, JOB_LABEL, requireMembership, ROLE_LABEL } from "@/lib/auth";
import { buildNav, NAV_COOKIE, orderTabs, RAIL_COOKIE, readNavMode, sidebarItems } from "@/lib/nav";

/** Midnight today in Manila, as an ISO time. */
function manilaMidnight() {
  const day = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
  return `${day}T00:00:00+08:00`;
}

export default async function BusinessLayout({ children, params }: LayoutProps<"/b/[businessId]">) {
  const { businessId } = await params;
  const { supabase, user, role, job, realRole, business, list } = await requireMembership(businessId);
  const base = `/b/${business.id}`;
  const audiences = audiencesFor(role);
  const viewing = realRole !== role;
  const roleName = `${ROLE_LABEL[role]}${job && role === "staff" ? ` · ${JOB_LABEL[job]}` : ""}`;
  const jar = await cookies();
  const mode = readNavMode(jar.get(NAV_COOKIE)?.value);
  const railClosed = jar.get(RAIL_COOKIE)?.value === "0";

  const [{ count: waiting }, sampleRead, latest, { count: doneToday }, runs, chatRead, teamRead, { count: unread }] = await Promise.all([
    supabase
      .from("ai_actions")
      .select("id", { count: "exact", head: true })
      .eq("business_id", business.id)
      .in("audience", audiences)
      .eq("status", "needs_ok"),
    // Sample shop data in this business? (Fails quietly before the sample shop SQL is run.)
    supabase.from("data_imports").select("id").eq("business_id", business.id).eq("is_sample", true).limit(1),
    supabase
      .from("ai_actions")
      .select("id, agent, kind, status, audience, title, created_at")
      .eq("business_id", business.id)
      .in("audience", audiences)
      .order("created_at", { ascending: false })
      .limit(6),
    supabase
      .from("ai_actions")
      .select("id", { count: "exact", head: true })
      .eq("business_id", business.id)
      .in("audience", audiences)
      .in("status", ["done", "approved"])
      .gte("created_at", manilaMidnight()),
    supabase.rpc("ai_runs_this_month", { p_business_id: business.id }),
    // The team chat: the latest 30 messages this person may see (fails quietly before its SQL is run).
    supabase
      .from("ai_chat_messages")
      .select("id, author, user_id, audience, body, link_label, link_path, created_at, action, action_status, action_result, decided_by")
      .eq("business_id", business.id)
      .in("audience", audiences)
      .order("created_at", { ascending: false })
      .limit(30),
    supabase.rpc("team_members", { p_business_id: business.id }),
    // Buyer chats waiting to be read (fails quietly before the inbox SQL is run, and for roles that cannot see it).
    supabase.from("inbox_threads").select("id", { count: "exact", head: true }).eq("business_id", business.id).gt("unread", 0),
  ]);
  const chat = chatRead.error ? null : ((chatRead.data ?? []) as ChatMessage[]).reverse();
  const names: Record<string, string> = {};
  for (const m of (teamRead.data ?? []) as { user_id: string; full_name: string | null; email: string }[]) {
    names[m.user_id] = m.full_name?.trim() || m.email.split("@")[0];
  }
  const hasSample = !sampleRead.error && (sampleRead.data ?? []).length > 0;

  const items = buildNav({ base, role, job, waiting: waiting ?? 0, unread: unread ?? 0 });

  return (
    <div className="shell">
      <nav className="side" aria-label="Business">
        <Logo href="/businesses" />
        <div className="bizname">
          {business.name}
          <div className="small muted" style={{ fontWeight: 400 }}>{roleName}</div>
        </div>
        {realRole === "owner" && <ViewAsSelect businessId={business.id} value={viewing ? viewValue({ role, job }) : ""} />}
        <SearchPalette businessId={business.id} pages={items.map(({ href, label, section }) => ({ href, label, section }))} />
        <SideNav items={sidebarItems(items, mode)} />
        <div className="navgap" />
        <AllTools items={items} mode={mode} />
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
        {viewing && <ViewAsBanner businessId={business.id} label={roleName} />}
        {hasSample && <SampleBanner businessId={business.id} canRemove={role === "owner" || role === "admin"} />}
        <OrdersTabs tabs={orderTabs(items)} />
        {children}
      </main>
      <RailFrame initialClosed={railClosed} waiting={waiting ?? 0}>
        <AiRail base={base} businessId={business.id} businessName={business.name} role={role}
          items={(latest.data ?? []) as RailItem[]} waiting={waiting ?? 0} doneToday={doneToday ?? 0}
          runsThisMonth={runs.error ? null : (runs.data as number | null)}
          chat={chat} me={user.id} names={names} canPost={CAN_WRITE.includes(role)} />
      </RailFrame>
    </div>
  );
}
