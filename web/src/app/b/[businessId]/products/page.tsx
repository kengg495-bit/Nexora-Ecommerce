import type { Metadata } from "next";
import { AddProductForm, ProductCostForm } from "./ProductForms";
import { requireMembership, SEES_MONEY, SETS_COSTS } from "@/lib/auth";
import { formatBps, formatPeso } from "@/lib/money";
import { gramsInName } from "@/lib/shipDetails";

export const metadata: Metadata = { title: "Products" };

type P = { id: string; sku: string | null; name: string; selling_price_centavos: number; unit_cost_centavos: number; is_active: boolean; units_30d: number };

export default async function ProductsPage({ params }: PageProps<"/b/[businessId]/products">) {
  const { businessId } = await params;
  const { supabase, role, business } = await requireMembership(businessId);
  const money = SEES_MONEY.includes(role);
  const canEdit = SETS_COSTS.includes(role);

  if (!money) {
    const { data } = await supabase
      .from("products")
      .select("id, sku, name, selling_price_centavos")
      .eq("business_id", business.id)
      .order("name");
    return (
      <div className="stack">
        <h1>Products</h1>
        <div className="card tablewrap">
          <table>
            <thead><tr><th>Product</th><th>SKU</th><th style={{ textAlign: "right" }}>Price</th></tr></thead>
            <tbody>
              {(data ?? []).map((p) => (
                <tr key={p.id} id={`p-${p.id}`}><td>{p.name}</td><td className="muted">{p.sku}</td><td style={{ textAlign: "right" }}>{formatPeso(p.selling_price_centavos)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  const [{ data }, weights] = await Promise.all([
    supabase.rpc("products_with_costs", { p_business_id: business.id }),
    // Weights are not money, so they are read directly, in the same order as the list. A product past the row limit shows no weight box.
    supabase.from("products").select("id, weight_grams").eq("business_id", business.id).order("name"),
  ]);
  const weight = new Map((weights.data ?? []).map((p) => [p.id as string, p.weight_grams as number | null]));
  const rows = (data ?? []) as P[];
  const missing = rows.filter((p) => p.is_active && !p.unit_cost_centavos).length;
  return (
    <div className="stack">
      <h1>Products</h1>
      <p className="muted">
        Cost is what one piece costs you. Staff never see costs. When you add a cost, past orders of that
        product that had no cost use it too. Weight is one packed piece in grams, for courier bookings.
      </p>
      {missing > 0 && <p className="notice warn">⚠ {missing} {missing === 1 ? "product needs" : "products need"} a cost. Fill the orange boxes.</p>}
      {canEdit && <AddProductForm businessId={business.id} />}
      <div className="card tablewrap">
        <table>
          <thead>
            <tr>
              <th>Product</th><th>Sold (30 days)</th><th style={{ textAlign: "right" }}>Margin</th>
              <th style={{ textAlign: "right" }}>{canEdit ? "Price · Cost (₱) · Weight (g)" : "Price · Cost"}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => {
              const margin = p.selling_price_centavos > 0 && p.unit_cost_centavos > 0
                ? Math.round(((p.selling_price_centavos - p.unit_cost_centavos) * 10000) / p.selling_price_centavos) : null;
              return (
                <tr key={p.id} id={`p-${p.id}`}>
                  <td>{p.name}{p.sku && <div className="small muted">{p.sku}</div>}</td>
                  <td>{p.units_30d}</td>
                  <td style={{ textAlign: "right" }} className="small">{margin === null ? "—" : formatBps(margin)}</td>
                  <td style={{ textAlign: "right" }}>
                    {canEdit ? (
                      <ProductCostForm businessId={business.id} productId={p.id} price={p.selling_price_centavos} cost={p.unit_cost_centavos}
                        weight={weight.get(p.id)} sizeInName={gramsInName(p.name)} />
                    ) : (
                      <>{formatPeso(p.selling_price_centavos)} · {p.unit_cost_centavos ? formatPeso(p.unit_cost_centavos) : <span className="bad">no cost</span>}</>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {rows.length === 0 && <p className="muted">No products yet. They are added when you upload orders.</p>}
      </div>
    </div>
  );
}
