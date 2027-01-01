// Date ranges for reports, in Philippine time.

export const RANGES = [
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "month", label: "This month" },
  { key: "lastmonth", label: "Last month" },
  { key: "90d", label: "Last 90 days" },
] as const;
export type RangeKey = (typeof RANGES)[number]["key"];

function manilaToday() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" })
    .format(new Date());
  return new Date(`${parts}T00:00:00Z`);
}
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

/** The date n days ago in Manila, as YYYY-MM-DD. */
export const manilaDaysAgo = (n: number) => ymd(addDays(manilaToday(), -n));

export function resolveRange(input: unknown) {
  const key = (RANGES.find((r) => r.key === input)?.key ?? "30d") as RangeKey;
  const today = manilaToday();
  let from: Date;
  let to = today;
  switch (key) {
    case "7d": from = addDays(today, -6); break;
    case "90d": from = addDays(today, -89); break;
    case "month": from = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)); break;
    case "lastmonth":
      from = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1));
      to = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 0));
      break;
    default: from = addDays(today, -29);
  }
  return { key, from: ymd(from), to: ymd(to), label: RANGES.find((r) => r.key === key)!.label };
}

export function shortDate(iso: string) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-PH", { month: "short", day: "numeric", timeZone: "UTC" });
}
