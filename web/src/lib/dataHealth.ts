// Data Health: what is missing in the shop's records, and what to fix first.
// Pure, so it can be tested without a database. The page counts; this file decides and explains. No AI is used.

import { formatPeso } from "./money.ts";
import { CAN_WRITE, MANAGES, ROLE_LABEL, SETS_COSTS, type Role } from "./roles.ts";
import { STOCK_ROLES } from "./stock.ts";

/** An open order this many days old should already be delivered, returned or cancelled. */
export const STALE_ORDER_DAYS = 15;
/** Ad spend is checked for this many days back. */
export const ADS_DAYS = 30;
/** How many examples each check shows. */
export const EXAMPLES = 5;

/** null = the count could not be read. It is then shown as "not checked", never as fine. */
export type Found = { count: number; examples: string[] } | null;

export type HealthInput = {
  /** Active products with a cost of zero, best sellers first. */
  noCost: Found;
  /** Orders still pending, confirmed or shipped after STALE_ORDER_DAYS, oldest first. */
  staleOrders: Found;
  /** Ad spend lines with no campaign name in the last ADS_DAYS. capped = more lines than were added up. */
  adsNoCampaign: (NonNullable<Found> & { centavos: number; capped?: boolean }) | null;
  /** Active products whose stock was never counted. */
  notCounted: Found;
};

export type HealthState = "fix" | "ok" | "unknown";
export type HealthCheck = {
  key: "no_cost" | "stale_orders" | "ads_no_campaign" | "not_counted";
  state: HealthState;
  title: string;
  detail: string;
  /** How to fix it, in one sentence. Only when there is something to fix. */
  fix?: string;
  /** Roles that can fix it on that page. */
  fixers: readonly Role[];
  examples: string[];
  cta: string;
  href: string; // relative to the business
};

const plural = (n: number, one: string, many: string) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/** What one check says when something is found, and when nothing is. */
type Rule = { key: HealthCheck["key"]; found: Found; name: string; fine: string; cta: string; href: string; title: string; detail: string; fix: string; fixers: readonly Role[] };

/**
 * Every check, in the order to work on them: problems first, then checks that could not run, then what is fine.
 * Problems keep the order below, which is how much each one bends the profit: cost, order results, ads, stock.
 */
export function checkHealth(i: HealthInput): HealthCheck[] {
  const n = (f: Found) => f?.count ?? 0;
  const ads = i.adsNoCampaign;
  const rules: Rule[] = [
    {
      key: "no_cost", found: i.noCost, name: "Product costs", fine: "Every active product has a cost.",
      title: `${plural(n(i.noCost), "product has", "products have")} no cost`,
      detail: "Their sales count as pure profit, so your profit shows higher than it really is.",
      fix: "Type what one piece costs you. Past orders with no cost use it too.",
      fixers: SETS_COSTS, cta: "Open Products", href: "/products",
    },
    {
      key: "stale_orders", found: i.staleOrders, name: "Order results", fine: `No order is still open after ${STALE_ORDER_DAYS} days.`,
      title: `${plural(n(i.staleOrders), "order has", "orders have")} no final status after ${STALE_ORDER_DAYS} days`,
      detail: "Verity still guesses whether they were delivered, so profit and the return rate are not final.",
      fix: "Upload your latest order file so each one becomes delivered, returned or cancelled.",
      fixers: CAN_WRITE, cta: "See these orders", href: "/orders?status=stale",
    },
    {
      key: "ads_no_campaign", found: ads, name: "Ad campaigns", fine: `All ad spend in the last ${ADS_DAYS} days has a campaign name.`,
      title: `${plural(n(ads), "ad spend line has", "ad spend lines have")} no campaign name`,
      detail: `${ads?.capped ? "At least " : ""}${formatPeso(ads?.centavos ?? 0, { whole: true })} in the last ${ADS_DAYS} days. It is in your profit, but nobody can tell which campaign spent it.`,
      fix: "Add the line again with its campaign name, then delete the one without. Uploading the file again would count it twice.",
      fixers: MANAGES, cta: "See these ads", href: "/costs?ads=no-campaign",
    },
    {
      key: "not_counted", found: i.notCounted, name: "Stock counts", fine: "Every active product has been counted.",
      title: `${plural(n(i.notCounted), "product was", "products were")} never counted`,
      detail: "Verity cannot warn you before these run out.",
      fix: "Count your best sellers first. Verity keeps the number moving after that.",
      fixers: STOCK_ROLES, cta: "Open Stock", href: "/stock",
    },
  ];
  const checks = rules.map((r): HealthCheck => {
    const base = { key: r.key, fixers: r.fixers, cta: r.cta, href: r.href };
    if (!r.found) return { ...base, state: "unknown", title: r.name, detail: "Could not be checked right now. Reload the page to try again.", examples: [] };
    if (r.found.count === 0) return { ...base, state: "ok", title: r.name, detail: r.fine, examples: [] };
    return { ...base, state: "fix", title: r.title, detail: r.detail, fix: r.fix, examples: r.found.examples.slice(0, EXAMPLES) };
  });
  const rank: Record<HealthState, number> = { fix: 0, unknown: 1, ok: 2 };
  return checks.sort((a, b) => rank[a.state] - rank[b.state]); // sort keeps the order above within each group
}

/** "Ask the owner or an admin..." for a role that can see a problem but not fix it, or null when it can. */
export function askWho(check: HealthCheck, role: Role): string | null {
  if (check.fixers.includes(role)) return null;
  const names = check.fixers.map((r) => ROLE_LABEL[r]);
  return `Your role cannot change this. Ask: ${names.join(", ")}.`;
}

/** One line for the top of the page. Never says all is well when a check could not run. */
export function healthSummary(checks: HealthCheck[]): { text: string; tone: "good" | "warn" } {
  const fix = checks.filter((c) => c.state === "fix").length;
  const unknown = checks.filter((c) => c.state === "unknown").length;
  const skipped = unknown ? ` ${plural(unknown, "check", "checks")} could not run.` : "";
  if (fix) return { text: `${plural(fix, "thing", "things")} to fix. Start at the top.${skipped}`, tone: "warn" };
  if (unknown) return { text: `Nothing found so far.${skipped}`, tone: "warn" };
  return { text: "Your data is complete. Nothing to fix.", tone: "good" };
}
