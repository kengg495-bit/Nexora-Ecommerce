import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CountForm, UpdateForms } from "./StockForms";
import { requireMembership } from "@/lib/auth";
import { LEVEL_LABEL, MOVE_LABEL, sortForStock, STOCK_ROLES, stockLevel, stockSummary, type StockProduct } from "@/lib/stock";
import { HelpTip } from "../HelpTip";

export const metadata: Metadata = { title: "Stock" };

const TABS = [
  { key: "all", label: "All" },
  { key: "low", label: "Low and out" },
  { key: "count", label: "Count" },
] as const;
const PILL = { out: " bad", low: " warn", ok: " good", not_counted: "" } as const;

const fmtTime = (iso: string) =>
  new Date(iso).toLocaleString("en-PH", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" });

export default async function StockPage({ params, searchParams }: PageProps<"/b/[businessId]/stock">) {
  const { businessId } = await params;
  const sp = await searchParams;
  const { supabase, role, job, business } = await requireMembership(businessId);
  const base = `/b/${business.id}`;
  if (role === "staff" && job === "creative") redirect(base);
  const canAct = (STOCK_ROLES as readonly string[]).includes(role);
  const tab = TABS.find((t) => t.key === sp.show)?.key ?? "all";

  const [{ data, error }, { data: moves }] = await Promise.all([
    supabase.from("products").select("id, name, sku, stock_tracked, stock_on_hand, low_stock_at")
      .eq("business_id", business.id).eq("is_active", true).order("name").limit(2000),
    supabase.from("stock_moves").select("product_id, change, on_hand, reason, note, created_at")
      .eq("business_id", business.id).order("created_at", { ascending: false }).limit(20),
  ]);
  if (error) {
    // 42703: the stock columns are not in this database yet.
    return (
      <div className="stack">
        <h1>Stock</h1>
        {error.code === "42703" ? (
          <p className="notice warn">
            Stock is not switched on in the database yet. The owner runs one SQL file in Supabase
            (supabase/migrations/20261221000001_stock.sql), then this page works.
          </p>
        ) : (
          <p className="notice error" role="alert">Could not load stock right now. Refresh the page to try again.</p>
        )}
      </div>
    );
  }
  const products = sortForStock((data ?? []) as StockProduct[]);
  const names = new Map(products.map((p) => [p.id, p.name]));
  const sum = stockSummary(products);
  const shown =
    tab === "low" ? products.filter((p) => ["out", "low"].includes(stockLevel(p)))
    : tab === "count" ? [...products].sort((a, b) => a.name.localeCompare(b.name))
    : products;
  const count = (key: string) => (key === "low" ? sum.out + sum.low : products.length);

  return (
    <div className="stack">
      <div>
        <h1>Stock</h1>
        <p className="muted">
          Stock goes down when an order is shipped and back up when a return is OK to sell again. Count a product
          once to start; after that, record deliveries from your supplier and anything damaged or given away.
        </p>
        <p className="small"><Link href={`${base}/restock`}>When will it run out? Open the Restock Forecast →</Link></p>
      </div>
      <HelpTip page="stock" />

      <div className="metrics">
        <div className="metric">
          <div className="muted">Out of stock</div>
          <div className={`value${sum.out ? " bad" : ""}`}>{sum.out}</div>
          <div className="small muted">products to restock now</div>
        </div>
        <div className="metric">
          <div className="muted">Running low</div>
          <div className="value">{sum.low}</div>
          <div className="small muted">at or below their alert</div>
        </div>
        <div className="metric">
          <div className="muted">Counted</div>
          <div className="value">{products.length - sum.not_counted} of {products.length}</div>
          <div className="small muted">products Verity tracks</div>
        </div>
      </div>

      <nav className="row" aria-label="Show">
        {TABS.map((t) => (
          <Link key={t.key} href={`${base}/stock?show=${t.key}`} className={`btn small${t.key === tab ? " pri" : ""}`}
            aria-current={t.key === tab ? "page" : undefined}>
            {t.label}{t.key !== "count" ? ` · ${count(t.key)}` : ""}
          </Link>
        ))}
      </nav>

      {products.length === 0 ? (
        <div className="card">
          <p className="muted">No products yet. They appear here once you add them or encode an order.</p>
          <Link className="btn small" href={`${base}/products`}>Go to Products</Link>
        </div>
      ) : tab === "count" ? (
        <div className="card stack">
          <p className="small muted">
            Count what is on the shelf and type it in. Verity shows what it expected only after you save, so the count stays honest.
          </p>
          <div className="tablewrap">
            <table>
              <thead><tr><th>Product</th><th>SKU</th><th>Counted</th></tr></thead>
              <tbody>
                {shown.map((p) => (
                  <tr key={p.id}>
                    <td>{p.name}</td>
                    <td className="muted">{p.sku ?? ""}</td>
                    <td>{canAct ? <CountForm businessId={business.id} productId={p.id} name={p.name} /> : <span className="muted small">View only</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : shown.length === 0 ? (
        <div className="card"><p className="muted">Nothing is low. 👍</p></div>
      ) : (
        <div className="card tablewrap">
          <table>
            <thead><tr><th>Product</th><th>On hand</th><th>Status</th><th>Low at</th>{canAct && <th />}</tr></thead>
            <tbody>
              {shown.map((p) => {
                const level = stockLevel(p);
                return (
                  <tr key={p.id}>
                    <td>{p.name}{p.sku ? <div className="small muted">{p.sku}</div> : null}</td>
                    <td><b>{p.stock_tracked ? p.stock_on_hand : "—"}</b></td>
                    <td><span className={`pill${PILL[level]}`}>{LEVEL_LABEL[level]}</span></td>
                    <td className="muted">{p.stock_tracked ? p.low_stock_at : ""}</td>
                    {canAct && (
                      <td>
                        <UpdateForms businessId={business.id} productId={p.id} name={p.name} lowAt={p.low_stock_at} tracked={p.stock_tracked} />
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab !== "count" && (moves?.length ?? 0) > 0 && (
        <section className="card stack" style={{ gap: 8 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>Latest changes</h2>
          <div className="tablewrap">
            <table>
              <thead><tr><th>When</th><th>Product</th><th>What</th><th>Change</th><th>On hand after</th></tr></thead>
              <tbody>
                {moves!.map((m, i) => (
                  <tr key={i}>
                    <td className="muted small">{fmtTime(m.created_at)}</td>
                    <td>{names.get(m.product_id) ?? "Removed product"}</td>
                    <td>{MOVE_LABEL[m.reason] ?? m.reason}{m.note ? <span className="muted small"> · {m.note}</span> : null}</td>
                    <td className={m.change < 0 ? "bad" : "good"}>{m.change > 0 ? `+${m.change}` : m.change}</td>
                    <td>{m.on_hand}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
