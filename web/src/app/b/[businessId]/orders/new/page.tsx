import type { Metadata } from "next";
import Link from "next/link";
import { requireMembership, CAN_WRITE, SEES_MONEY } from "@/lib/auth";
import { aiEnabled } from "@/lib/ai/readOrder";
import { campaignNames } from "@/lib/campaignNames";
import { agentMode } from "@/lib/ai/runner";
import { buyerText, type ResponderMessage } from "@/lib/ai/chatResponder";
import type { ProductOption } from "@/lib/encode";
import { EncodeOrder } from "./EncodeOrder";

export const metadata: Metadata = { title: "Encode an order" };

export default async function EncodeOrderPage({ params, searchParams }: PageProps<"/b/[businessId]/orders/new">) {
  const { businessId } = await params;
  const { chat, thread } = await searchParams;
  const { supabase, user, role, business } = await requireMembership(businessId);
  if (!CAN_WRITE.includes(role)) {
    return <p className="notice">Your role can read orders but not add them. <Link href={`/b/${business.id}/orders`}>Back to Orders</Link></p>;
  }
  const { data } = await supabase
    .from("products")
    .select("id, name, sku, selling_price_centavos")
    .eq("business_id", business.id)
    .eq("is_active", true)
    .order("name")
    .limit(1000);
  // "Open in Encode an order" from the team chat: start with the chat the person pasted there.
  let initialText = "";
  if (typeof chat === "string" && /^[0-9a-f-]{36}$/.test(chat)) {
    const { data: m } = await supabase.from("ai_chat_messages").select("body")
      .eq("id", chat).eq("business_id", business.id).eq("author", "user").eq("user_id", user.id).maybeSingle();
    initialText = (m?.body ?? "").replace(/@[A-Za-z]+\s*/g, "").trim();
  }
  // "Make an order" from the Inbox: start with what the buyer wrote in that chat.
  if (!initialText && typeof thread === "string" && /^[0-9a-f-]{36}$/.test(thread)) {
    const { data: msgs } = await supabase.from("inbox_messages").select("direction, body")
      .eq("thread_id", thread).eq("business_id", business.id).order("created_at", { ascending: false }).limit(20);
    initialText = buyerText(((msgs ?? []) as ResponderMessage[]).reverse());
  }
  const products: ProductOption[] = (data ?? []).map((p) => ({ id: p.id, name: p.name, sku: p.sku, price: Number(p.selling_price_centavos) }));

  return (
    <div className="stack">
      <div className="row between">
        <div>
          <h1 style={{ margin: 0 }}>Encode an order</h1>
          <p className="muted" style={{ margin: "4px 0 0" }}>From a chat or a screenshot. The AI fills in the form; you check it and save.</p>
        </div>
        <Link className="btn small" href={`/b/${business.id}/orders`}>← Orders</Link>
      </div>
      <EncodeOrder businessId={business.id} products={products} campaigns={await campaignNames(supabase, business.id, SEES_MONEY.includes(role))} initialText={initialText} aiOn={aiEnabled() && (await agentMode(supabase, business.id, "order_encoder")) !== "off"} />
    </div>
  );
}
