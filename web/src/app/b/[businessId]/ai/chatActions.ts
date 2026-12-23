"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireMembership, CAN_WRITE, ROLE_LABEL } from "@/lib/auth";
import { agentByKey } from "@/lib/ai/agents";
import { chatText } from "@/lib/ai/chatModel";
import { aiEnabled } from "@/lib/ai/readOrder";
import { agentMode, runAgent } from "@/lib/ai/runner";
import {
  CHAT_LINK, CHAT_NAME, CHAT_SYSTEM, courierIn, factsReply, factsText, looksLikeOrderChat, moneyBlockedReply,
  orderRefIn, routeMessage, sameCourier, type ChatAgent, type ChatFacts, type ChatIntent,
} from "@/lib/ai/teamChat";
import { confirmMessage } from "@/lib/codRisk";
import { todayManila } from "@/lib/encode";
import { formatPeso } from "@/lib/money";
import { claimMessage, recoveryTotals, type RecoveryCase } from "@/lib/recovery";
import { SEES_MONEY } from "@/lib/roles";
import { stockLevel } from "@/lib/stock";

// The Verity AI team chat. Every read below runs as the signed-in person, so row security decides
// what a helper can see for them: staff never get money facts, whatever they ask.

const MAX_TEXT = 2000;
type Reply = { body: string; link?: { label: string; path: string } | null };

const daysAgo = (n: number) => {
  const d = new Date(`${todayManila()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
};
const pct = (bps: number | null | undefined) => (bps === null || bps === undefined ? null : `${(bps / 100).toFixed(1)}%`);

async function orderFacts(sb: SupabaseClient, bid: string): Promise<ChatFacts> {
  const count = (q: PromiseLike<{ count: number | null }>) => Promise.resolve(q).then((r) => r.count ?? 0);
  const base = () => sb.from("orders").select("id", { count: "exact", head: true }).eq("business_id", bid);
  const [pending, toPack, onTheWay, today, late, cod] = await Promise.all([
    count(base().eq("status", "pending")),
    count(base().eq("status", "confirmed")),
    count(base().eq("status", "shipped")),
    count(base().eq("order_date", todayManila())),
    count(base().in("status", ["pending", "confirmed"]).lt("order_date", daysAgo(2))),
    count(sb.from("ai_actions").select("id", { count: "exact", head: true }).eq("business_id", bid).eq("kind", "cod_confirm").eq("status", "needs_ok")),
  ]);
  return {
    "New orders today": today,
    "Pending (not confirmed yet)": pending,
    "Confirmed, waiting to pack and ship": toPack,
    "On the way with the courier": onTheWay,
    "Not shipped after 2 days": late,
    "Risky COD orders waiting for the buyer to confirm": cod,
  };
}

async function stockFacts(sb: SupabaseClient, bid: string): Promise<ChatFacts> {
  const { data } = await sb.from("products").select("name, stock_tracked, stock_on_hand, low_stock_at")
    .eq("business_id", bid).eq("is_active", true).limit(1000);
  const list = data ?? [];
  const out = list.filter((p) => stockLevel(p) === "out").map((p) => p.name);
  const low = list.filter((p) => stockLevel(p) === "low").map((p) => `${p.name} (${p.stock_on_hand} left)`);
  const counted = list.filter((p) => p.stock_tracked).length;
  return {
    "Products with stock counted": `${counted} of ${list.length}`,
    "Out of stock": out.length ? out.slice(0, 8).join(", ") : "none",
    "Low stock": low.length ? low.slice(0, 8).join(", ") : "none",
  };
}

async function profitFacts(sb: SupabaseClient, bid: string): Promise<ChatFacts> {
  const { data } = await sb.rpc("profit_summary", { p_business_id: bid, p_from: daysAgo(6), p_to: todayManila() }).single<{
    orders_count: number; delivered_count: number; rts_rate_bps: number | null; estimated_profit_centavos: number;
    verified_profit_centavos: number; awaiting_settlement_centavos: number;
  }>();
  if (!data) return { "Profit, last 7 days": "no data yet" };
  return {
    "Period": "last 7 days",
    "Orders": data.orders_count,
    "Delivered": data.delivered_count,
    "Estimated profit (counts orders still on the way)": formatPeso(Number(data.estimated_profit_centavos)),
    "Verified profit (proven by payout reports)": formatPeso(Number(data.verified_profit_centavos)),
    "Return rate (RTS)": pct(data.rts_rate_bps),
    "Delivered but not paid out yet": formatPeso(Number(data.awaiting_settlement_centavos)),
  };
}

async function recoveryCases(sb: SupabaseClient, bid: string) {
  const { data } = await sb.rpc("recovery_cases", { p_business_id: bid });
  return (data ?? []) as RecoveryCase[];
}

async function recoveryFacts(sb: SupabaseClient, bid: string): Promise<ChatFacts> {
  const cases = await recoveryCases(sb, bid);
  const t = recoveryTotals(cases);
  const byWho = new Map<string, number>();
  for (const c of cases.filter((c) => !c.claim_status)) {
    const who = c.courier || c.channel;
    byWho.set(who, (byWho.get(who) ?? 0) + c.amount_centavos);
  }
  const top = [...byWho.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([w, c]) => `${w} ${formatPeso(c)}`).join(", ");
  return {
    "Money to claim": `${formatPeso(t.toDoCentavos)} on ${t.toDoCount} orders`,
    "Biggest amounts by courier or marketplace": top || "none",
    "Claims filed, waiting for a reply": `${formatPeso(t.filedCentavos)} on ${t.filedCount} orders`,
    "Won back so far": formatPeso(t.wonCentavos),
  };
}

async function factsFor(sb: SupabaseClient, bid: string, intent: ChatIntent, seesMoney: boolean): Promise<ChatFacts> {
  switch (intent) {
    case "orders":
    case "cod":
      return orderFacts(sb, bid);
    case "stock":
      return stockFacts(sb, bid);
    case "profit":
      return profitFacts(sb, bid);
    case "recovery":
      return recoveryFacts(sb, bid);
    default: {
      const parts = await Promise.all([
        orderFacts(sb, bid),
        stockFacts(sb, bid),
        seesMoney ? profitFacts(sb, bid) : Promise.resolve({}),
        seesMoney ? recoveryFacts(sb, bid) : Promise.resolve({}),
      ]);
      return Object.assign({}, ...parts);
    }
  }
}

/** A COD confirmation message for one order, written with the same words as the COD Risk Check. No AI. */
async function confirmReply(sb: SupabaseClient, bid: string, shop: string, text: string): Promise<Reply> {
  const ref = orderRefIn(text);
  if (!ref) return { body: "COD Risk Check here. Tell me the order number, like \"confirm message for order 1043\"." };
  const { data: o } = await sb.from("orders")
    .select("customer_name, city, collect_amount_centavos, payment_method, order_items(product_name, quantity)")
    .eq("business_id", bid).eq("external_ref", ref).maybeSingle();
  if (!o) return { body: `COD Risk Check here. I can't find order ${ref}. Check the number on the Orders page.`, link: { label: "Open Orders", path: "/orders" } };
  const items = ((o.order_items ?? []) as { product_name: string; quantity: number }[])
    .map((i) => `${i.quantity} ${i.product_name}`).join(", ");
  const msg = confirmMessage({ name: o.customer_name ?? "", shop, items: items || "ang order", amount: formatPeso(Number(o.collect_amount_centavos)), city: o.city ?? "" });
  const note = o.payment_method === "cod" || o.payment_method === "cop" ? "" : " (Note: this order is not COD.)";
  return { body: `Here is the confirmation message for order ${ref}. Copy it and send it to the buyer:${note}\n\n${msg}` };
}

/** What can be claimed, from a courier if one is named, with the first claim message ready. No AI. */
async function claimReply(sb: SupabaseClient, bid: string, shop: string, text: string): Promise<Reply> {
  const who = courierIn(text);
  const all = (await recoveryCases(sb, bid)).filter((c) => !c.claim_status);
  const cases = who ? all.filter((c) => sameCourier(who, c.courier, c.channel)) : all;
  const link = CHAT_LINK.claim;
  if (!cases.length) {
    return { body: `Money Recovery here. Nothing to claim${who ? ` from ${who}` : ""} right now. Upload the latest remittance or payout report so I can check again.`, link };
  }
  const total = cases.reduce((s, c) => s + c.amount_centavos, 0);
  const first = [...cases].sort((a, b) => b.amount_centavos - a.amount_centavos)[0];
  const body = `Money Recovery here. ${cases.length} order${cases.length === 1 ? "" : "s"}, ${formatPeso(total)} to claim${who ? ` from ${who}` : ""}. ` +
    `Here is the claim message for the biggest one. Send it, then press "I filed it" on Money recovery:\n\n${claimMessage(first, shop)}`;
  return { body: body.slice(0, 3900), link };
}

async function buildReply(o: {
  sb: SupabaseClient; bid: string; shop: string; plan: string; role: keyof typeof ROLE_LABEL; text: string;
  agent: ChatAgent; intent: ChatIntent; seesMoney: boolean; questionId: string;
}): Promise<Reply> {
  const { sb, bid, shop, text, agent, intent, seesMoney } = o;
  const def = agentByKey(agent);
  if (agent !== "ask_verity" && (await agentMode(sb, bid, agent)) === "off") {
    return { body: `${CHAT_NAME[agent]} is switched off. An owner or admin can turn it on in AI permissions.`, link: { label: "Open AI permissions", path: "/ai/settings" } };
  }
  if (intent === "encode") {
    if (!looksLikeOrderChat(text)) {
      return { body: "Order Encoder here. Paste the buyer's chat (name, phone number, address and items) in one message and I'll set it up in Encode an order." };
    }
    return {
      body: "Order Encoder here. Got it, boss. I put this chat in Encode an order. Press \"Fill in with AI\", check the form, then save.",
      link: { label: "Open in Encode an order", path: `/orders/new?chat=${o.questionId}` },
    };
  }
  if (intent === "confirm_message") return confirmReply(sb, bid, shop, text);
  if (intent === "claim") return claimReply(sb, bid, shop, text);

  const facts = await factsFor(sb, bid, intent, seesMoney);
  const link = CHAT_LINK[intent];
  if (!aiEnabled()) return { body: factsReply(agent, facts), link };
  try {
    const body = await runAgent({ supabase: sb, businessId: bid, plan: o.plan, agent: "ask_verity" }, () =>
      chatText(
        CHAT_SYSTEM({ agent, job: def?.job ?? "help the team", business: shop, role: ROLE_LABEL[o.role].toLowerCase(), seesMoney }),
        `Facts (today is ${todayManila()}, Manila time):\n${factsText(facts) || "- none yet"}\n\nMessage from the ${ROLE_LABEL[o.role].toLowerCase()}:\n${text}`,
      ),
    );
    return { body, link };
  } catch {
    // Switched off, allowance used up, or the AI is busy: the plain facts still answer the question.
    return { body: factsReply(agent, facts), link };
  }
}

export type ChatResult = { ok: true } | { ok: false; error: string };

/** Posts a message to the team chat and the helper that owns the topic answers it. */
export async function sendChatMessage(businessId: string, input: string): Promise<ChatResult> {
  const { supabase, role, business } = await requireMembership(businessId);
  if (!CAN_WRITE.includes(role)) return { ok: false, error: "Your role can read the team chat but not post in it." };
  const text = String(input ?? "").trim().slice(0, MAX_TEXT);
  if (!text) return { ok: false, error: "Type a message first." };

  const seesMoney = SEES_MONEY.includes(role);
  const route = routeMessage(text);
  const blocked = route.audience === "money" && !seesMoney;
  const audience = blocked ? "team" : route.audience;

  const { data: q, error } = await supabase.from("ai_chat_messages")
    .insert({ business_id: business.id, author: "user", audience, body: text })
    .select("id").single();
  if (error || !q) return { ok: false, error: "Could not send. Please try again." };

  const reply: Reply = blocked
    ? { body: moneyBlockedReply(route.agent) }
    : await buildReply({ sb: supabase, bid: business.id, shop: business.name, plan: business.plan, role, text, agent: route.agent, intent: route.intent, seesMoney, questionId: q.id });

  await supabase.from("ai_chat_messages").insert({
    business_id: business.id, author: route.agent, audience, body: reply.body.slice(0, 4000), reply_to: q.id,
    link_label: reply.link?.label ?? null, link_path: reply.link?.path ?? null,
  });
  revalidatePath(`/b/${business.id}`, "layout");
  return { ok: true };
}
