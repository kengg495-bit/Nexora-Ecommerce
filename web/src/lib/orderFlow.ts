// Orders board: how an order moves from "to confirm" to "delivered" (or back as a return).
// Pure, so it can be tested. The page applies the change only if the order is still where it was.

export type Lane = "confirm" | "ship" | "on_the_way" | "returning" | "delivered";
export type Step = "confirm" | "cancel" | "book" | "ship" | "deliver" | "rts" | "got_back";
export const RTS_STATUSES = ["refused", "failed_delivery", "unclaimed", "returned_to_seller"] as const;
/** Not finished yet: no delivered, returned or cancelled. */
export const OPEN_STATUSES = ["pending", "confirmed", "shipped"] as const;
export type RtsStatus = (typeof RTS_STATUSES)[number];
export const RETURN_CONDITIONS = ["resellable", "damaged", "lost"] as const;
export type ReturnCondition = (typeof RETURN_CONDITIONS)[number];

/** Common couriers in the Philippines; the person can also type another. */
export const COURIERS = ["J&T Express", "Flash Express", "LBC", "Ninja Van", "JRS Express", "2GO", "Lalamove", "GrabExpress", "Shopee Xpress", "Lazada Logistics"];

export const LANES: { key: Lane; title: string; help: string }[] = [
  { key: "confirm", title: "To confirm", help: "New orders. Confirm with the buyer before packing." },
  { key: "ship", title: "To pack and ship", help: "Confirmed. Pack it, take a packing photo, hand it to the courier, add the tracking number." },
  { key: "on_the_way", title: "On the way", help: "With the courier, last 45 days. Mark delivered or returned." },
  { key: "returning", title: "Coming back", help: "Returns from the last 45 days. Mark them when they reach you." },
  { key: "delivered", title: "Delivered", help: "The last 7 days." },
];

export const RTS_LABEL: Record<RtsStatus, string> = {
  refused: "Buyer refused",
  failed_delivery: "Failed delivery",
  unclaimed: "Not picked up",
  returned_to_seller: "Returned, other reason",
};
export const CONDITION_LABEL: Record<ReturnCondition, string> = {
  resellable: "OK, can sell again",
  damaged: "Damaged",
  lost: "Lost, never came back",
};

export type BoardOrder = { status: string; returned_at: string | null; return_condition: string | null };

/** Which lane an order sits in, or null when it is finished (cancelled, delivered long ago, back home). */
export function laneOf(o: BoardOrder): Lane | null {
  if (o.status === "pending") return "confirm";
  if (o.status === "confirmed") return "ship";
  if (o.status === "shipped") return "on_the_way";
  if ((RTS_STATUSES as readonly string[]).includes(o.status)) return o.returned_at || o.return_condition ? null : "returning";
  if (o.status === "delivered") return "delivered";
  return null;
}

export type StepInput = {
  courier?: string;
  tracking?: string;
  reason?: string; // an RTS status
  condition?: string; // a return condition
  note?: string;
};

export type StepPlan = { from: string[]; patch: Record<string, string | null>; needsNotReturned?: boolean };

/** What a step changes, and from which statuses it is allowed. An error string when the input is not enough. */
export function planStep(step: Step, input: StepInput, now: string): StepPlan | string {
  switch (step) {
    case "confirm":
      return { from: ["pending"], patch: { status: "confirmed" } };
    case "cancel":
      return { from: ["pending", "confirmed"], patch: { status: "cancelled" } };
    case "book": {
      // The courier is booked but the parcel is still here: keep the tracking number, do not ship yet.
      const courier = (input.courier ?? "").trim().slice(0, 60);
      const tracking = (input.tracking ?? "").trim().replace(/\s+/g, "").slice(0, 60);
      if (!courier || !tracking) return "Add the courier and the tracking number first.";
      return { from: ["confirmed"], patch: { courier, tracking_number: tracking } };
    }
    case "ship": {
      const courier = (input.courier ?? "").trim().slice(0, 60);
      if (!courier) return "Pick the courier first.";
      const tracking = (input.tracking ?? "").trim().replace(/\s+/g, "").slice(0, 60);
      return {
        from: ["confirmed", "pending"],
        // A blank box keeps the tracking number the order already has (imports often carry one).
        patch: { status: "shipped", courier, ...(tracking ? { tracking_number: tracking } : {}), shipped_at: now },
      };
    }
    case "deliver":
      return { from: ["shipped"], patch: { status: "delivered", delivered_at: now } };
    case "rts": {
      const reason = input.reason ?? "";
      if (!(RTS_STATUSES as readonly string[]).includes(reason)) return "Pick why it came back.";
      const note = (input.note ?? "").trim().slice(0, 200);
      return { from: ["shipped"], patch: { status: reason, rts_reason: note || RTS_LABEL[reason as RtsStatus] } };
    }
    case "got_back": {
      const condition = input.condition ?? "";
      if (!(RETURN_CONDITIONS as readonly string[]).includes(condition)) return "Pick the condition of the item.";
      // "Lost" means it never arrived: no return date, so the courier can be asked to pay (Money recovery).
      return {
        from: [...RTS_STATUSES],
        patch: { return_condition: condition, returned_at: condition === "lost" ? null : now },
        needsNotReturned: true, // only parcels not yet marked back
      };
    }
  }
}

/** Whole days since the order date, in Manila. */
export function ageDays(orderDate: string, today: string): number {
  const d = (s: string) => Date.parse(`${s.slice(0, 10)}T00:00:00Z`);
  return Math.max(0, Math.round((d(today) - d(orderDate)) / 86_400_000));
}
