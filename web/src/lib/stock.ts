/** Who may count and change stock (finance looks only). */
export const STOCK_ROLES = ["owner", "admin", "staff"] as const;

// Stock: what the Stock page and Home show. Pure, so it can be tested. The database moves the numbers.

export type StockProduct = {
  id: string;
  name: string;
  sku: string | null;
  stock_tracked: boolean;
  stock_on_hand: number;
  low_stock_at: number;
};
export type StockLevel = "out" | "low" | "ok" | "not_counted";

export const LEVEL_LABEL: Record<StockLevel, string> = {
  out: "Out of stock",
  low: "Low",
  ok: "OK",
  not_counted: "Not counted yet",
};

export const MOVE_LABEL: Record<string, string> = {
  count: "Counted",
  received: "Received",
  adjust: "Adjusted",
  shipped: "Shipped",
  returned: "Returned, OK",
  cancelled: "Cancelled order",
  corrected: "Order changed",
};

export function stockLevel(p: Pick<StockProduct, "stock_tracked" | "stock_on_hand" | "low_stock_at">): StockLevel {
  if (!p.stock_tracked) return "not_counted";
  if (p.stock_on_hand <= 0) return "out";
  if (p.stock_on_hand <= p.low_stock_at) return "low";
  return "ok";
}

/** Out of stock first, then low (fewest first), then the rest by name. */
export function sortForStock<T extends StockProduct>(list: T[]): T[] {
  const rank: Record<StockLevel, number> = { out: 0, low: 1, ok: 2, not_counted: 3 };
  return [...list].sort((a, b) =>
    rank[stockLevel(a)] - rank[stockLevel(b)] ||
    (stockLevel(a) === "low" ? a.stock_on_hand - b.stock_on_hand : 0) ||
    a.name.localeCompare(b.name),
  );
}

export function stockSummary(list: StockProduct[]) {
  const s = { out: 0, low: 0, ok: 0, not_counted: 0 };
  for (const p of list) s[stockLevel(p)]++;
  return s;
}

/** A whole number typed by a person: "12", " 1,200 ", "-3". null when it is not one. */
export function parseQty(v: unknown): number | null {
  const t = String(v ?? "").trim().replace(/,/g, "");
  if (!/^-?\d{1,7}$/.test(t)) return null;
  return Number(t);
}

/** What to tell the person after a count (blind: they only see the difference after saving). */
export function countMessage(r: { before: number; change: number; after: number; first_count: boolean }, name: string): string {
  if (r.first_count) return `${name}: started tracking at ${r.after}.`;
  if (r.change === 0) return `${name}: ${r.after}, matches what Verity expected.`;
  const n = Math.abs(r.change);
  return `${name}: counted ${r.after}, Verity expected ${r.before} (${n} ${r.change < 0 ? "missing" : "extra"}). Saved as ${r.after}.`;
}
