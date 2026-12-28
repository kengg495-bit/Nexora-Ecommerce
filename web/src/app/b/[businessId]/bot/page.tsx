import type { Metadata } from "next";
import Link from "next/link";
import { CAN_WRITE, MANAGES, requireMembership } from "@/lib/auth";
import { readBotInfo } from "@/lib/shopBot";
import { BotAutoForm, BotInfoForm, BotTestChat } from "./BotParts";

export const metadata: Metadata = { title: "Verity Bot" };

export default async function BotPage({ params }: PageProps<"/b/[businessId]/bot">) {
  const { businessId } = await params;
  const { supabase, role, job, business } = await requireMembership(businessId);
  if (!CAN_WRITE.includes(role) || job === "creative") {
    return (
      <div className="stack">
        <h1 style={{ margin: 0 }}>Verity Bot</h1>
        <p className="notice">The bot is for the people who answer buyers. Ask an owner or admin if you need access.</p>
      </div>
    );
  }
  const manager = MANAGES.includes(role);
  const month = `${new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" }).slice(0, 7)}-01`;
  const [{ data, error }, pages, usage] = await Promise.all([
    supabase.from("businesses").select("bot_info, bot_auto, bot_budget_centavos").eq("id", business.id).single(),
    supabase.from("channel_connections").select("id", { count: "exact", head: true }).eq("business_id", business.id).neq("status", "disconnected"),
    manager ? supabase.from("bot_usage").select("replies, cost_micros").eq("business_id", business.id).eq("month", month).maybeSingle() : { data: null },
  ]);

  return (
    <div className="stack">
      <div>
        <h1 style={{ margin: 0 }}>Verity Bot</h1>
        <p className="muted" style={{ margin: "4px 0 0" }}>
          An AI seller that talks to buyers, answers from your own shop, and takes the complete order. Refunds, complaints and health questions go to your team.
        </p>
      </div>
      {!error && (manager
        ? <BotAutoForm businessId={business.id} on={data.bot_auto} budget={data.bot_budget_centavos / 100} pages={pages.count ?? 0} replies={usage.data?.replies ?? 0} cost={Number(usage.data?.cost_micros ?? 0) / 1_000_000} />
        : <p className="notice">{data.bot_auto ? "The bot answers buyers on this shop's Pages." : "The bot does not answer real buyers. Only the test chat works."}</p>)}
      {error ? (
        <p className="notice error" role="alert">The bot is not ready on this site yet. Please try again later.</p>
      ) : (
        <div className="grid" style={{ gap: 16, alignItems: "start", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))" }}>
          {manager ? <BotInfoForm businessId={business.id} saved={readBotInfo(data.bot_info)} /> : (
            <div className="card"><p className="muted">The owner or an admin writes the shop&apos;s answers. You can test them here.</p></div>
          )}
          <BotTestChat businessId={business.id} shipping={readBotInfo(data.bot_info).shipping} />
        </div>
      )}
      <p className="muted small">
        Prices and stock come from <Link href={`/b/${business.id}/products`}>Products</Link>.
        {manager && <> Topics kept for people are in <Link href={`/b/${business.id}/ai/settings`}>AI permissions</Link>.</>}
      </p>
    </div>
  );
}
