// My queue: today's work for a staff shift, in the order it should be done.
// Pure, so it can be tested. The page reads the orders and counts; nothing here touches money.

import { ageDays } from "./orderFlow.ts";

export type QueueOrder = {
  id: string;
  external_ref: string | null;
  customer_name: string | null;
  order_date: string;
  status: string; // pending or confirmed
  packing_photo_path: string | null;
};

export type QueueInput = {
  open: QueueOrder[];
  /** Order ids with a risky-COD card still waiting for the buyer's YES. */
  waitingForYes: Set<string>;
  /** Returns not marked back yet (last 45 days, like the board). */
  comingBack: number;
  /** Counted products. Missing before the stock SQL is run. */
  stock?: { out: number; low: number };
  /** Other AI feed cards waiting for a person (risky-COD cards are already in "Confirm with the buyer"). */
  feedWaiting: number;
  today: string; // YYYY-MM-DD in Manila
  shipDays: number;
};

export type QueueLine = { id: string; label: string; note?: string; late?: boolean };

export type QueueStep = {
  key: "confirm" | "pack" | "returns" | "stock" | "feed";
  title: string;
  help: string;
  count: number;
  href: string; // relative to the business
  cta: string;
  lines: QueueLine[];
};

const SHOW = 5;

/** Oldest first: those orders have waited longest and are most likely to be refused. */
function lines(list: QueueOrder[], today: string, shipDays: number, note: (o: QueueOrder) => string | undefined): QueueLine[] {
  return [...list]
    .sort((a, b) => a.order_date.localeCompare(b.order_date))
    .slice(0, SHOW)
    .map((o) => {
      const age = ageDays(o.order_date, today);
      const late = age > shipDays;
      return {
        id: o.id,
        label: `${o.external_ref ?? "No order no."} · ${o.customer_name ?? "No name"} · ${age === 0 ? "today" : `${age}d`}${late ? " · late" : ""}`,
        note: note(o),
        late,
      };
    });
}

/** The steps of the shift. A step with count 0 is done. */
export function buildQueue(i: QueueInput): QueueStep[] {
  const pending = i.open.filter((o) => o.status === "pending");
  const confirmed = i.open.filter((o) => o.status === "confirmed");
  const noPhoto = confirmed.filter((o) => !o.packing_photo_path).length;
  const late = confirmed.filter((o) => ageDays(o.order_date, i.today) > i.shipDays).length;

  const steps: QueueStep[] = [
    {
      key: "confirm",
      title: "Confirm with the buyer",
      help: "New orders. Message or call the buyer before packing.",
      count: pending.length,
      href: "/orders/board",
      cta: "Open To confirm",
      lines: lines(pending, i.today, i.shipDays, (o) => (i.waitingForYes.has(o.id) ? "Risky COD: wait for the buyer's YES" : undefined)),
    },
    {
      key: "pack",
      title: "Pack and ship",
      help: [
        late ? `${late} late` : "",
        noPhoto ? `${noPhoto} still need a packing photo` : "",
      ].filter(Boolean).join(" · ") || "Take a packing photo, hand it to the courier, add the tracking number.",
      count: confirmed.length,
      href: "/orders/board",
      cta: "Open To pack and ship",
      lines: lines(confirmed, i.today, i.shipDays, (o) => (o.packing_photo_path ? undefined : "No packing photo yet")),
    },
    {
      key: "returns",
      title: "Receive returns",
      help: "When a returned parcel arrives, check the item and mark its condition.",
      count: i.comingBack,
      href: "/orders/board",
      cta: "Open Coming back",
      lines: [],
    },
  ];
  if (i.stock) {
    const { out, low } = i.stock;
    steps.push({
      key: "stock",
      title: "Restock",
      help: out > 0 ? `${out} out of stock${low ? `, ${low} running low` : ""}. Tell the owner or record what arrived.` : `${low} running low.`,
      count: out + low,
      href: "/stock?show=low",
      cta: "Open stock",
      lines: [],
    });
  }
  steps.push({
    key: "feed",
    title: "Answer the AI helpers",
    help: "Other cards that wait for a person, like a new product that needs its cost.",
    count: i.feedWaiting,
    href: "/ai",
    cta: "Open AI feed",
    lines: [],
  });
  return steps;
}

/** How many things are left in the shift (orders and cards; stock counts as one task). */
export function leftToDo(steps: QueueStep[]): number {
  return steps.reduce((n, s) => n + (s.key === "stock" ? (s.count > 0 ? 1 : 0) : s.count), 0);
}
