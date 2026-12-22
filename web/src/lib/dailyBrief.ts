// Daily Brief email: yesterday's sales and profit, the two things to watch today, and the rest that needs attention.
// Pure (no database, no sending), so it can be tested. The daily job gathers the numbers and sends it.

import { buildAttention, type AttentionItem } from "./attention.ts";
import { formatPeso } from "./money.ts";

/** What daily_brief_data() returns (numbers come back from Postgres as numbers or strings). */
export type BriefData = {
  day: string;
  orders: number | string;
  delivered_sales: number | string;
  estimated_profit: number | string;
  ad_spend: number | string;
  owed: number | string;
  overdue: number | string;
  rts_rate_bps: number | string | null;
  finished: number | string;
  missing_cost: number | string;
  losers: { name: string; profit: number | string }[];
  unpaid_count: number | string;
  unpaid: number | string;
  cod_to_confirm: number | string;
  late_to_ship: number | string;
  stock_out: number | string;
  stock_low: number | string;
  to_claim_count: number | string;
  to_claim: number | string;
};

export type Brief = { subject: string; text: string; html: string; watch: AttentionItem[]; more: AttentionItem[] };

const n = (v: number | string | null | undefined) => Number(v ?? 0) || 0;
const plural = (c: number, one: string, many: string) => `${c} ${c === 1 ? one : many}`;

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** "Monday, December 21" for an ISO date. */
export function longDay(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-PH", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
}

/** Yesterday and today in Manila, as ISO dates. */
export function manilaDays(now = new Date()): { today: string; yesterday: string } {
  const today = now.toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
  const y = new Date(`${today}T00:00:00Z`);
  y.setUTCDate(y.getUTCDate() - 1);
  return { today, yesterday: y.toISOString().slice(0, 10) };
}

/** The items worth doing today: Home's "Needs attention" plus money that can still be claimed, most urgent first. */
export function briefItems(d: BriefData): AttentionItem[] {
  const items = buildAttention({
    unpaid: { count: n(d.unpaid_count), centavos: n(d.unpaid) },
    codToConfirm: n(d.cod_to_confirm),
    lateToShip: n(d.late_to_ship),
    overdueCentavos: n(d.overdue),
    losers: (d.losers ?? []).map((l) => ({ name: l.name, profitCentavos: n(l.profit) })),
    productsMissingCost: n(d.missing_cost),
    rtsRateBps: d.rts_rate_bps === null || d.rts_rate_bps === undefined ? null : n(d.rts_rate_bps),
    finishedOrders: n(d.finished),
    stock: { out: n(d.stock_out), low: n(d.stock_low) },
  });
  // Claims that are not "unpaid" (those are already the first money item): short-paid, lost returns, fees.
  const claim = n(d.to_claim);
  if (n(d.to_claim_count) > 0 && claim > n(d.unpaid)) {
    const extra: AttentionItem = {
      key: "claim",
      icon: "↩",
      title: `${formatPeso(claim, { whole: true })} you can still claim`,
      detail: `${plural(n(d.to_claim_count), "case", "cases")} in Money recovery with a claim message ready to send`,
      cta: "Open Money recovery",
      href: "/recovery",
    };
    const at = items.findIndex((i) => i.href === "/recovery");
    if (at >= 0) items.splice(at, 1, extra);
    else items.splice(Math.min(items.length, 2), 0, extra);
  }
  return items;
}

export function buildBrief(d: BriefData, businessName: string, siteUrl: string, businessId: string): Brief {
  const base = `${siteUrl.replace(/\/$/, "")}/b/${businessId}`;
  const sales = n(d.delivered_sales);
  const profit = n(d.estimated_profit);
  const orders = n(d.orders);
  const owed = n(d.owed);
  const items = briefItems(d);
  const watch = items.slice(0, 2);
  const more = items.slice(2);
  const day = longDay(d.day);

  const subject = orders === 0
    ? `${businessName}: no new orders yesterday${watch.length ? ` · ${plural(items.length, "thing", "things")} to check` : ""}`
    : `${businessName}: ${plural(orders, "order", "orders")} yesterday, ${formatPeso(profit, { whole: true })} est. profit`;

  const headline = orders === 0
    ? `No new orders on ${day}.`
    : `${day}: ${plural(orders, "new order", "new orders")}, ${formatPeso(sales, { whole: true })} in delivered sales, ` +
      `about ${formatPeso(profit, { whole: true })} ${profit >= 0 ? "profit" : "loss"} after costs and ads.`;
  const owedLine = owed > 0 ? `Couriers and platforms still owe you ${formatPeso(owed, { whole: true })} (last 30 days).` : "";

  const text = [
    `Good morning! Here is ${businessName} in one minute.`,
    "",
    headline,
    owedLine,
    "",
    watch.length ? "WATCH THESE TODAY" : "Nothing urgent today. Nice.",
    ...watch.map((w, i) => `${i + 1}. ${w.title} — ${w.detail}\n   ${w.cta}: ${base}${w.href}`),
    ...(more.length ? ["", "ALSO WORTH A LOOK", ...more.map((w) => `- ${w.title}: ${base}${w.href}`)] : []),
    "",
    `Open Verity: ${base}`,
    "",
    "Profit is an estimate until the courier or platform report proves it. You get this email because you can see",
    `this business's money. Turn it off in Settings: ${base}/settings`,
  ].filter((l, i, all) => !(l === "" && all[i - 1] === "")).join("\n");

  const e = escapeHtml;
  const card = (w: AttentionItem, big: boolean) =>
    `<tr><td style="padding:12px 14px;border:1px solid #e8ebf3;border-radius:10px;background:${big ? "#fff8e6" : "#ffffff"}">` +
    `<div style="font-weight:700;font-size:15px;color:#11182f">${e(w.title)}</div>` +
    `<div style="font-size:13px;color:#495573;margin:2px 0 8px">${e(w.detail)}</div>` +
    `<a href="${e(base + w.href)}" style="font-size:13px;color:#433cdf;font-weight:600;text-decoration:none">${e(w.cta)} →</a>` +
    `</td></tr><tr><td style="height:8px"></td></tr>`;
  const html =
    `<!doctype html><html><body style="margin:0;background:#f4f6fb;font-family:Arial,Helvetica,sans-serif;color:#11182f">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">` +
    `<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border-radius:14px;padding:22px">` +
    `<tr><td style="font-size:13px;color:#495573">Verity Daily Brief · ${e(businessName)}</td></tr>` +
    `<tr><td style="font-size:18px;line-height:1.45;padding:10px 0 4px">${e(headline)}</td></tr>` +
    (owedLine ? `<tr><td style="font-size:14px;color:#495573;padding-bottom:6px">${e(owedLine)}</td></tr>` : "") +
    `<tr><td style="font-size:15px;font-weight:700;padding:16px 0 8px">${watch.length ? "Watch these today" : "Nothing urgent today. Nice."}</td></tr>` +
    `<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${watch.map((w) => card(w, true)).join("")}</table></td></tr>` +
    (more.length
      ? `<tr><td style="font-size:14px;font-weight:700;padding:10px 0 6px">Also worth a look</td></tr>` +
        `<tr><td><ul style="margin:0;padding-left:18px;font-size:13px;color:#495573">` +
        more.map((w) => `<li style="margin:4px 0"><a href="${e(base + w.href)}" style="color:#433cdf;text-decoration:none">${e(w.title)}</a></li>`).join("") +
        `</ul></td></tr>`
      : "") +
    `<tr><td style="padding:18px 0 6px"><a href="${e(base)}" style="display:inline-block;background:#433cdf;color:#ffffff;padding:10px 18px;border-radius:10px;font-weight:700;font-size:14px;text-decoration:none">Open Verity</a></td></tr>` +
    `<tr><td style="font-size:12px;color:#6b7590;padding-top:12px;line-height:1.5">Profit is an estimate until the courier or platform report proves it. ` +
    `You get this email because you can see this business's money. <a href="${e(base)}/settings" style="color:#6b7590">Turn it off in Settings</a>.</td></tr>` +
    `</table></td></tr></table></body></html>`;

  return { subject, text, html, watch, more };
}
