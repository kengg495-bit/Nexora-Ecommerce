// "Getting started" checklist on Home: the steps that make Verity's numbers real, ticked from real data.
// Sample shop data never counts. Pure, so it can be tested.

export type ChecklistInput = {
  hasOrders: boolean; // the seller's own orders (uploaded or encoded), not the sample shop
  products: number; // the seller's own active products
  productsMissingCost: number; // of those, how many have no cost yet
  hasPayoutReport: boolean; // a courier or platform payout report the seller uploaded
  hasShipDetails: boolean | null; // the sender and usual parcel are saved for courier bookings; null when it cannot be asked yet
  teamSize: number; // members, including the owner
  openInvites: number; // invites not accepted yet
};

export type ChecklistStep = {
  key: "orders" | "costs" | "payout" | "shipping" | "team";
  title: string;
  detail: string;
  done: boolean;
  cta: string;
  href: string; // relative to the business
};

export function buildChecklist(i: ChecklistInput) {
  const steps: ChecklistStep[] = [
    {
      key: "orders",
      title: "Upload last month's orders",
      detail: "The order export from Shopee, TikTok Shop or Lazada, or your own sheet. Verity remembers the columns.",
      done: i.hasOrders,
      cta: "Upload orders",
      href: "/import",
    },
    {
      key: "costs",
      title: "Add the cost of every product",
      detail:
        i.products > 0 && i.productsMissingCost > 0
          ? `${i.productsMissingCost} of ${i.products} products have no cost yet, so profit shows higher than it is.`
          : "Without costs, Verity cannot tell which products lose money.",
      done: i.products > 0 && i.productsMissingCost === 0,
      cta: "Add costs",
      href: "/products",
    },
    {
      key: "payout",
      title: "Upload a courier or platform payout report",
      detail: "J&T, Flash, LBC remittance or the Shopee / TikTok payout file. It turns estimates into verified money and finds what you can claim.",
      done: i.hasPayoutReport,
      cta: "Upload a report",
      href: "/import",
    },
    {
      key: "shipping",
      title: "Answer your shipping details once",
      detail: "Your pickup address and usual parcel weight. After this, booking a courier is one press per order.",
      done: i.hasShipDetails === true,
      cta: "Answer",
      href: "/settings#shipping",
    },
    {
      key: "team",
      title: "Invite your team",
      detail: "Staff see orders, not your costs. A partner or accountant can read the numbers and change nothing.",
      done: i.teamSize > 1 || i.openInvites > 0,
      cta: "Invite",
      href: "/team",
    },
  ];
  if (i.hasShipDetails === null) steps.splice(steps.findIndex((s) => s.key === "shipping"), 1);
  const doneCount = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done) ?? null;
  return { steps, doneCount, total: steps.length, allDone: doneCount === steps.length, next };
}
