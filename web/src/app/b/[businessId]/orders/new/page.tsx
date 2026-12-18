import type { Metadata } from "next";
import Link from "next/link";
import { requireMembership, CAN_WRITE } from "@/lib/auth";
import { aiEnabled } from "@/lib/ai/readOrder";
import { agentMode } from "@/lib/ai/runner";
import type { ProductOption } from "@/lib/encode";
import { EncodeOrder } from "./EncodeOrder";

export const metadata: Metadata = { title: "Encode an order" };

export default async function EncodeOrderPage({ params }: PageProps<"/b/[businessId]/orders/new">) {
  const { businessId } = await params;
  const { supabase, role, business } = await requireMembership(businessId);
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
      <EncodeOrder businessId={business.id} products={products} aiOn={aiEnabled() && (await agentMode(supabase, business.id, "order_encoder")) !== "off"} />
    </div>
  );
}
