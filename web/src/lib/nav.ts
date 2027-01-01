// The business menu: which pages a role sees, which are in the Simple menu, and how they are grouped.
import { CAN_WRITE, MANAGES, SEES_MONEY, type Job, type Role } from "./roles.ts";

export type NavMode = "simple" | "all";
export const NAV_COOKIE = "vnav";
export const RAIL_COOKIE = "vrail";

export type NavItem = {
  key: string;
  href: string;
  label: string;
  icon: string;
  section: string;
  /** Shown in the Simple menu. */
  simple?: boolean;
  /** Not in the Simple menu: it is a tab of the Orders page there. */
  toolsOnly?: boolean;
  /** Other paths that should mark this item as the current page. */
  match?: string[];
  count?: number;
};

export const SECTIONS = ["Workspace", "Sell", "Money", "AI helpers", "Business"] as const;

/** "all" only when the person chose it; new accounts start with the Simple menu. */
export const readNavMode = (v: string | undefined): NavMode => (v === "all" ? "all" : "simple");

export function buildNav({ base, role, job, waiting = 0, unread = 0 }: { base: string; role: Role; job: Job | null; waiting?: number; unread?: number }): NavItem[] {
  const money = SEES_MONEY.includes(role);
  const manager = MANAGES.includes(role);
  const creative = role === "staff" && job === "creative";
  const writes = CAN_WRITE.includes(role);
  const orderPaths = [`${base}/orders`, `${base}/queue`];
  const items: (NavItem | false)[] = [
    { key: "home", href: base, label: money ? "Profit" : "Home", icon: "home", section: "Workspace", simple: true },
    writes && !creative && { key: "import", href: `${base}/import`, label: "Upload files", icon: "upload", section: "Workspace", simple: true },
    writes && !creative && { key: "inbox", href: `${base}/inbox`, label: "Inbox", icon: "inbox", section: "Sell", simple: true, count: unread },
    writes && !creative && { key: "bot", href: `${base}/bot`, label: "Verity Bot", icon: "ai", section: "Sell", simple: manager },
    !creative && { key: "orders", href: `${base}/orders`, label: "Orders", icon: "orders", section: "Sell", simple: true, match: orderPaths },
    !creative && { key: "queue", href: `${base}/queue`, label: "My queue", icon: "queue", section: "Sell", toolsOnly: true },
    writes && !creative && { key: "encode", href: `${base}/orders/new`, label: "Encode an order", icon: "encode", section: "Sell", toolsOnly: true },
    !creative && { key: "board", href: `${base}/orders/board`, label: "Orders board", icon: "board", section: "Sell", toolsOnly: true },
    { key: "products", href: `${base}/products`, label: "Products", icon: "products", section: "Sell", simple: true },
    !creative && { key: "stock", href: `${base}/stock`, label: "Stock", icon: "stock", section: "Sell", simple: !money },
    !creative && { key: "restock", href: `${base}/restock`, label: "Restock Forecast", icon: "restock", section: "Sell" },
    money && { key: "ads", href: `${base}/ads`, label: "Ads Analyst", icon: "ads", section: "Money" },
    money && { key: "audit", href: `${base}/audit`, label: "Profit Leak Audit", icon: "audit", section: "Money" },
    money && { key: "data-health", href: `${base}/data-health`, label: "Data health", icon: "health", section: "Money" },
    money && { key: "profit-guard", href: `${base}/profit-guard`, label: "Profit Guard", icon: "guard", section: "Money" },
    money && { key: "cash-flow", href: `${base}/cash-flow`, label: "Cash flow", icon: "cash", section: "Money" },
    money && { key: "recovery", href: `${base}/recovery`, label: "Money recovery", icon: "recover", section: "Money", simple: true },
    !creative && { key: "costs", href: `${base}/costs`, label: money ? "Ads and expenses" : "Expenses", icon: "costs", section: "Money", simple: money },
    { key: "ai", href: `${base}/ai`, label: "AI feed", icon: "ai", section: "AI helpers", simple: true, count: waiting },
    manager && { key: "ai-settings", href: `${base}/ai/settings`, label: "AI permissions", icon: "settings", section: "AI helpers" },
    { key: "team", href: `${base}/team`, label: "Team", icon: "team", section: "Business" },
    { key: "settings", href: `${base}/settings`, label: "Settings", icon: "settings", section: "Business", simple: true },
    manager && { key: "activity", href: `${base}/activity`, label: "Activity log", icon: "activity", section: "Business" },
  ];
  return items.filter((i): i is NavItem => Boolean(i));
}

/** What the sidebar lists: the Simple menu, or every page. The All tools panel always lists every page. */
export const sidebarItems = (items: NavItem[], mode: NavMode) =>
  mode === "all" ? items : items.filter((i) => i.simple && !i.toolsOnly);

/** True when this item is the page being shown. The business home matches only itself. */
export function isCurrent(item: NavItem, path: string) {
  if (path === item.href) return true;
  return (item.match ?? []).some((m) => path === m || path.startsWith(`${m}/`));
}

/** The tabs on every order page, in the order staff use them during a shift. */
export function orderTabs(items: NavItem[]) {
  const by = new Map(items.map((i) => [i.key, i]));
  return [
    by.get("orders") && { href: by.get("orders")!.href, label: "All orders" },
    by.get("board") && { href: by.get("board")!.href, label: "Board" },
    by.get("queue") && { href: by.get("queue")!.href, label: "My queue" },
    by.get("encode") && { href: by.get("encode")!.href, label: "Encode an order" },
  ].filter((t): t is { href: string; label: string } => Boolean(t));
}
