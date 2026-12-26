import type { Metadata } from "next";
import Link from "next/link";
import { CAN_WRITE, MANAGES, requireMembership } from "@/lib/auth";
import { readBotInfo } from "@/lib/shopBot";
import { BotInfoForm, BotTestChat } from "./BotParts";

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
  const { data, error } = await supabase.from("businesses").select("bot_info").eq("id", business.id).single();
  const manager = MANAGES.includes(role);

  return (
    <div className="stack">
      <div>
        <h1 style={{ margin: 0 }}>Verity Bot</h1>
        <p className="muted" style={{ margin: "4px 0 0" }}>
          An AI seller that talks to buyers, answers from your own shop, and takes the complete order. Refunds, complaints and health questions go to your team.
        </p>
      </div>
      <p className="notice">Test only for now: the bot does not answer real buyers yet.</p>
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
