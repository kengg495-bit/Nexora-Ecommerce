// Phase 6.5: one small "What is this page?" tip at the top of each main page. Each can be closed; it stays
// closed for that user (saved in their account, with a cookie so it hides at once on this browser).

export const TIP_PAGES = ["home", "orders", "profit-guard", "cash-flow", "recovery", "stock"] as const;
export type TipPage = (typeof TIP_PAGES)[number];

// Pages that already explain themselves under the title get only the "Start here" line, so nothing is said twice.
export const TIPS: Record<TipPage, { title: string; body?: string; first: string }> = {
  home: {
    title: "What is this page?",
    body: "Your profit after every cost: product cost, shipping, platform fees, returns and ads. Estimated profit counts orders still on the way; verified profit counts only money a courier or platform report proves.",
    first: "Start here: look at \"Couriers and platforms still owe you\" and the Profit Leak Audit.",
  },
  orders: {
    title: "What is this page?",
    body: "Every order from your uploads and from Encode an order. Filter by status to find orders stuck on the way or returned.",
    first: "Start here: the Board view shows what to pack, ship and follow up on today.",
  },
  "profit-guard": {
    title: "Tip",
    first: "Start here: fix the products that lose the most first. Raise the price, or check the cost you entered.",
  },
  "cash-flow": {
    title: "Tip",
    first: "Start here: look for days when more goes out than comes in, and plan ad spend around them.",
  },
  recovery: {
    title: "Tip",
    first: "Start here: work from the biggest amount down. Press \"I filed it\" after you send each claim.",
  },
  stock: {
    title: "Tip",
    first: "Start here: count your best sellers first. Those are the ones that hurt most when they run out.",
  },
};

export const TIP_COOKIE = "vtips";
export const TIP_META_KEY = "closed_tips";

/** Tips closed, from the account and this browser's cookie together. Unknown names are dropped. */
export function closedTips(meta: unknown, cookie: string | undefined): Set<TipPage> {
  const fromMeta = Array.isArray(meta) ? meta.filter((x): x is string => typeof x === "string") : [];
  const fromCookie = (cookie ?? "").split(",");
  return new Set([...fromMeta, ...fromCookie].filter((x): x is TipPage => (TIP_PAGES as readonly string[]).includes(x)));
}

/** The list to save after closing one more tip. */
export function closeTip(closed: Set<TipPage>, page: TipPage): TipPage[] {
  return TIP_PAGES.filter((p) => p === page || closed.has(p));
}
