// Ads Analyst: which campaigns really earn after returns, fees and ad spend. Plain math, no AI.
// Pure, so it can be tested. The database adds up (ad_report); this file judges and explains.
import { formatPeso } from "./money.ts";
import { shortDate } from "./period.ts";
import { daysSince } from "./restock.ts";

/** Fewer delivered or returned orders than this is too few to judge a campaign. */
export const MIN_FINISHED = 10;
/** When more than this share of all orders has no tag, a losing campaign may own some of them: no "stop". */
export const MAX_UNTAGGED = 0.2;
/** Orders older than this make ads look worse than they are; ad spend older than this makes them look better. */
export const FRESH_DAYS = 3;
export const MAX_CAMPAIGN = 200;

/** Money in centavos. Cancelled orders are in none of these. */
export type AdRow = {
  /** null = ad spend with no campaign name, and orders with no tag. */
  campaign: string | null;
  spend: number;
  last_spend: string | null;
  orders: number;
  delivered: number;
  returned: number;
  /** Not shipped yet or still on the way. */
  waiting: number;
  /** Profit of delivered orders plus the loss on returned ones, before ad spend. */
  done_profit: number;
  /** What the waiting orders will likely earn, using the shop's usual delivery rate. */
  waiting_profit: number;
  /** Delivered or waiting orders with a product that has no cost yet: their profit is too high. */
  no_cost: number;
};

export type Verdict = "stop" | "watch" | "keep" | "early" | "no_orders" | "no_spend";
export type Judged = AdRow & {
  campaign: string;
  verdict: Verdict;
  /** Real profit so far: finished orders minus all of the ad spend. */
  profit: number;
  /** The same, with what the waiting orders will likely earn. */
  likely: number;
  /** Returned share of the finished orders, 0 to 1. null when none is finished. */
  returnRate: number | null;
  why: string;
};

export const VERDICT_LABEL: Record<Verdict, string> = {
  stop: "Stop",
  watch: "Watch",
  keep: "Keep",
  early: "Too early",
  no_orders: "No tagged orders",
  no_spend: "No ad spend",
};

/** One name however it was typed: spaces tidied, at most MAX_CAMPAIGN long. Must match ad_report() in the database. */
export const cleanCampaign = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_CAMPAIGN).trim();

const peso = (c: number) => formatPeso(c, { whole: true });
const orders = (n: number) => `${n.toLocaleString("en-US")} ${n === 1 ? "order" : "orders"}`;

/** What the whole shop's data is missing. */
export type Gaps = {
  /** Share of all orders with no tag, 0 to 1. */
  untaggedShare: number;
  /** The orders are not up to date. */
  stale: boolean;
  /** The last day with ad spend, only when that is too old. */
  spendUntil: string | null;
  /** Ad spend with no campaign name. */
  unnamedSpend: number;
};

export function judge(r: AdRow & { campaign: string }, shop: Gaps): Judged {
  const finished = r.delivered + r.returned;
  const profit = r.done_profit - r.spend;
  const likely = profit + r.waiting_profit;
  const say = (verdict: Verdict, why: string): Judged =>
    ({ ...r, verdict, why, profit, likely, returnRate: finished ? r.returned / finished : null });

  if (r.spend <= 0) return say("no_spend", "These orders carry this tag, but no ad spend has this name. Check the spelling in Ads and expenses, or read it as sales without ads.");
  if (r.orders === 0) return say("no_orders", "No order carries this name, so Verity cannot tell what it earned. Tag its orders with the same name.");
  if (finished < MIN_FINISHED) return say("early", `Only ${orders(finished)} finished. Verity judges from ${MIN_FINISHED}.`);
  if (r.waiting > finished) return say("early", `${orders(r.waiting)} still waiting, more than the ${finished} finished.`);
  if (shop.stale) return say("early", "Your orders are not up to date, so this cannot be judged yet.");

  if (profit < 0 && likely < 0) {
    if (shop.untaggedShare > MAX_UNTAGGED) {
      return say("watch", `It loses ${peso(-likely)} on its tagged orders, but ${Math.round(shop.untaggedShare * 100)}% of your orders have no tag and some may belong here. Tag them before you stop it.`);
    }
    return say("stop", r.waiting
      ? `It lost ${peso(-profit)} so far, and still loses ${peso(-likely)} if the waiting orders go as usual.`
      : `It lost ${peso(-profit)} after returns, fees and ad spend.`);
  }
  if (profit > 0 && likely > 0) {
    if (r.no_cost) return say("watch", `It shows a profit, but ${orders(r.no_cost)} ${r.no_cost === 1 ? "has" : "have"} a product with no cost yet, so the real profit is lower. Add the cost first.`);
    if (shop.spendUntil) return say("watch", `It shows a profit, but your ad spend is only entered until ${shortDate(shop.spendUntil)}. If you still run ads, add the latest spend first.`);
    if (shop.unnamedSpend >= Math.min(profit, likely)) return say("watch", `It shows a profit, but ${peso(shop.unnamedSpend)} of ad spend has no campaign name. If some of it belongs here, this ad may be losing.`);
    return say("keep", `It earned ${peso(profit)} after returns, fees and ad spend.`);
  }
  if (profit < 0) return say("watch", `It is ${peso(-profit)} short so far, but the waiting orders should cover it. Look again when they arrive.`);
  if (profit > 0) return say("watch", `It earned ${peso(profit)} so far, but the waiting orders may take that back.`);
  return say("watch", "It neither earns nor loses.");
}

const RANK: Record<Verdict, number> = { stop: 0, watch: 1, keep: 2, early: 3, no_orders: 4, no_spend: 5 };

export type Analysis = {
  list: Judged[];
  untagged: { orders: number; share: number };
  /** Ad spend with no campaign name: it belongs to no row in the list. */
  unnamedSpend: number;
};

/** Every campaign, what to stop first; the biggest spend leads each group. `to` is the last day of the period. */
export function analyse(rows: AdRow[], stale: boolean, to: string): Analysis {
  const none = rows.find((r) => r.campaign === null);
  const all = rows.reduce((n, r) => n + r.orders, 0);
  const untagged = { orders: none?.orders ?? 0, share: all ? (none?.orders ?? 0) / all : 0 };
  const unnamedSpend = none?.spend ?? 0;
  const lastSpend = rows.reduce<string | null>((d, r) => (r.last_spend && (!d || r.last_spend > d) ? r.last_spend : d), null);
  const gaps: Gaps = { untaggedShare: untagged.share, stale, unnamedSpend, spendUntil: (daysSince(lastSpend, to) ?? 0) > FRESH_DAYS ? lastSpend : null };
  const list = rows
    .filter((r): r is AdRow & { campaign: string } => r.campaign !== null)
    .map((r) => judge(r, gaps))
    // Its own spend stopped while other ads go on: it ended, or its file was not uploaded. Nobody can tell, so say it.
    .map((r) => (r.verdict === "keep" && r.last_spend && daysSince(r.last_spend, to)! > FRESH_DAYS
      ? { ...r, why: `${r.why} Its ad spend is entered until ${shortDate(r.last_spend)}: if it still runs, add the latest spend first.` } : r))
    .sort((a, b) => RANK[a.verdict] - RANK[b.verdict] || b.spend - a.spend || a.campaign.localeCompare(b.campaign));
  return { list, untagged, unnamedSpend };
}

/** The line at the top. It never says all is well when nothing could be judged. */
export function adsSummary(list: Judged[]): { text: string; tone: "ok" | "warn" | "" } {
  const of = (v: Verdict) => list.filter((r) => r.verdict === v);
  const stop = of("stop");
  const watch = of("watch").length;
  const keep = of("keep").length;
  const lost = of("no_orders").length;
  const blind = lost ? ` ${lost} with ad spend but no tagged orders.` : "";
  const rest = [watch && `${watch} to watch`, keep && `${keep} to keep`].filter(Boolean).join(", ");
  if (stop.length) {
    const loss = stop.reduce((n, r) => n - r.profit, 0);
    return { text: `${stop.length} to stop: ${stop.length === 1 ? "it" : "together they"} lost ${peso(loss)} in this period.${rest ? ` ${rest}.` : ""}${blind}`, tone: "warn" };
  }
  if (watch || (keep && lost)) return { text: `${rest}.${blind}`, tone: "warn" };
  if (keep) return { text: `${rest}. No campaign with enough finished orders is losing money.`, tone: "ok" };
  return { text: `No campaign can be judged yet.${blind}`, tone: lost ? "warn" : "" };
}

/** The math behind one row, in words. */
export function explainAd(r: Judged): string {
  const parts = [
    `${r.delivered} delivered and ${r.returned} returned made ${peso(r.done_profit)} after product cost, shipping, fees and returns.`,
    `Minus ${peso(r.spend)} ad spend is ${peso(r.profit)}.`,
  ];
  if (r.waiting) parts.push(`${orders(r.waiting)} still waiting ${r.waiting === 1 ? "is" : "are"} likely worth ${peso(r.waiting_profit)}, which would make it ${peso(r.likely)}.`);
  return parts.join(" ");
}
