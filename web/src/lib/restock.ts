// Restock Forecast: when stock runs out, when to order, and how many. Plain math, no AI.
// Pure, so it can be tested. The database counts (restock_numbers); this file computes and explains.

/** Sales are averaged over this many full days, ending yesterday. Must match restock_numbers() in the database. */
export const WINDOW_DAYS = 30;
/** Fewer days or fewer pieces than this is too little to forecast from. */
export const MIN_DAYS = 14;
export const MIN_SOLD = 10;
/** "Order soon" starts this many days before the order date. */
export const SOON_DAYS = 7;
/** When the newest order is older than this, sales and stock are both out of date. */
export const FRESH_DAYS = 3;
export const MAX_SETTING_DAYS = 365;

export type RestockRow = {
  product_id: string;
  name: string;
  sku: string | null;
  on_hand: number;
  /** Pieces in recent orders that are not shipped yet: still on the shelf, already promised. */
  reserved: number;
  /** Pieces ordered in the window, without cancelled orders. */
  sold: number;
  /** Of those, pieces that came back and can be sold again. */
  back: number;
  /** Full days since the first sale in the window, at most WINDOW_DAYS. */
  days: number;
  /** Days from ordering to arrival. null = the owner has not said yet. */
  supplier_days: number | null;
  /** How many days the new stock should last after it arrives. */
  keep_days: number;
};

export type RestockState = "now" | "soon" | "ok" | "no_supplier_days" | "not_enough" | "no_sales";
export type Forecast = RestockRow & {
  state: RestockState;
  available: number;
  /** null when there is not enough data, like every number below. */
  perDay: number | null;
  daysLeft: number | null;
  runsOut: string | null;
  orderBy: string | null;
  quantity: number | null;
};

export const STATE_LABEL: Record<RestockState, string> = {
  now: "Order now",
  soon: "Order soon",
  ok: "OK for now",
  no_supplier_days: "Add supplier days",
  not_enough: "Not enough data",
  no_sales: "No sales lately",
};

const DAY = 86_400_000;
const toMs = (ymd: string) => new Date(`${ymd}T00:00:00Z`).getTime();
const addDays = (ymd: string, n: number) => new Date(toMs(ymd) + n * DAY).toISOString().slice(0, 10);

/** One product. Whole numbers are kept until the last step, so nothing is lost to rounding. */
export function forecast(r: RestockRow, today: string): Forecast {
  const available = r.on_hand - r.reserved;
  const nothing = { perDay: null, daysLeft: null, runsOut: null, orderBy: null, quantity: null };
  if (r.sold <= 0) return { ...r, ...nothing, available, state: "no_sales" };
  const net = r.sold - r.back; // what really left for good
  if (r.days < MIN_DAYS || r.sold < MIN_SOLD || net <= 0) return { ...r, ...nothing, available, state: "not_enough" };

  const perDay = net / r.days;
  const daysLeft = Math.max(0, Math.floor((available * r.days) / net));
  const runsOut = addDays(today, daysLeft);
  if (r.supplier_days === null) return { ...r, available, perDay, daysLeft, runsOut, orderBy: null, quantity: null, state: "no_supplier_days" };

  const spare = daysLeft - r.supplier_days; // days that can still pass before ordering
  const wait = Math.max(0, spare);
  return {
    ...r, available, perDay, daysLeft, runsOut,
    orderBy: addDays(today, wait),
    // Enough to sell until the order date, until it arrives, and for the days to keep after that, minus what is there.
    quantity: Math.max(0, Math.ceil((net * (wait + r.supplier_days + r.keep_days)) / r.days) - available),
    state: spare <= 0 ? "now" : spare <= SOON_DAYS ? "soon" : "ok",
  };
}

const RANK: Record<RestockState, number> = { now: 0, soon: 1, no_supplier_days: 2, ok: 3, not_enough: 4, no_sales: 5 };

/** What to order first comes first; the soonest to run out leads each group. */
export function forecastAll(rows: RestockRow[], today: string): Forecast[] {
  return rows.map((r) => forecast(r, today)).sort((a, b) =>
    RANK[a.state] - RANK[b.state] || (a.daysLeft ?? 0) - (b.daysLeft ?? 0) || a.name.localeCompare(b.name));
}

/** The math behind one row, in words. */
export function explain(f: Forecast): string {
  const back = f.back ? `, minus ${f.back} that came back OK` : "";
  const shelf = f.reserved ? `${f.on_hand} on hand, minus ${f.reserved} waiting to ship, is ${f.available}` : `${f.on_hand} on hand`;
  if (f.state === "no_sales") return `No orders in the last ${WINDOW_DAYS} days. ${shelf}.`;
  if (f.perDay === null) {
    return `${f.sold} ordered in ${f.days} ${f.days === 1 ? "day" : "days"}${back}. A forecast needs at least ${MIN_DAYS} days and ${MIN_SOLD} pieces.`;
  }
  const rate = `${f.sold} ordered in ${f.days} days${back}, is about ${formatRate(f.perDay)} a day. ${shelf}: about ${f.daysLeft} ${f.daysLeft === 1 ? "day" : "days"} left.`;
  if (f.quantity === null) return rate;
  const wait = Math.max(0, f.daysLeft! - f.supplier_days!);
  const until = wait ? `${wait} ${wait === 1 ? "day" : "days"} until you order, ` : "";
  return `${rate} To cover ${until}${f.supplier_days} supplier days plus ${f.keep_days} days to keep, order ${f.quantity}.`;
}

/** The line at the top. "Nothing to order" only when Verity really knows that for at least one product and lacks no answer. */
export function restockSummary(list: Forecast[]): { text: string; tone: "ok" | "warn" | "" } {
  const n = (s: RestockState) => list.filter((f) => f.state === s).length;
  const ask = n("no_supplier_days");
  const parts: string[] = [];
  if (n("now") + n("soon")) parts.push(`${n("now")} to order now, ${n("soon")} to order within a week.`);
  if (ask) parts.push(`${ask} ${ask === 1 ? "product needs" : "products need"} supplier days before Verity can say when to order.`);
  if (parts.length) return { text: parts.join(" "), tone: "warn" };
  if (n("ok")) return { text: `Nothing to order within a week, for the ${n("ok")} ${n("ok") === 1 ? "product" : "products"} with enough data.`, tone: "ok" };
  return { text: "Not enough sales yet to forecast any product.", tone: "" };
}

/** Slow sellers need two decimals: 0.37 a day must not read as 0.4. */
export const formatRate = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: n < 1 ? 2 : 1 });

/** Days since the newest order, or null when there is none. */
export function daysSince(newest: string | null, today: string): number | null {
  return newest ? Math.round((toMs(today) - toMs(newest)) / DAY) : null;
}

/** Days typed by a person. null when it is not a whole number from min to MAX_SETTING_DAYS. */
export function parseDays(v: unknown, min: number): number | null {
  const t = String(v ?? "").trim();
  if (!/^\d{1,3}$/.test(t)) return null;
  const n = Number(t);
  return n >= min && n <= MAX_SETTING_DAYS ? n : null;
}
