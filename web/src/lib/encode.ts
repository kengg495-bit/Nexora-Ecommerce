// Helpers for "Encode an order": plain functions, safe in client and server code, unit-tested.

export const CHANNELS = [
  { value: "facebook", label: "Facebook" },
  { value: "instagram", label: "Instagram" },
  { value: "tiktok", label: "TikTok" },
  { value: "shopee", label: "Shopee" },
  { value: "lazada", label: "Lazada" },
  { value: "website", label: "Website" },
  { value: "other", label: "Other" },
] as const;

export const PAYMENTS = [
  { value: "cod", label: "COD (cash on delivery)" },
  { value: "prepaid", label: "Paid already (GCash, Maya, bank)" },
  { value: "cop", label: "Cash on pickup" },
  { value: "credit_terms", label: "Pay later (terms)" },
  { value: "other", label: "Other" },
] as const;

export type Channel = (typeof CHANNELS)[number]["value"];
export type Payment = (typeof PAYMENTS)[number]["value"];

export type DraftItem = { product_id: string; product: string; qty: string; price: string };
export type Draft = {
  channel: Channel;
  payment: Payment;
  customer_name: string;
  customer_phone: string;
  address: string;
  city: string;
  province: string;
  shipping_fee: string;
  discount: string;
  notes: string;
  /** The ad campaign, video or vlogger this order came from. Typed by a person, never guessed. */
  campaign: string;
  items: DraftItem[];
};

export type ProductOption = { id: string; name: string; sku: string | null; price: number };

export const emptyItem = (): DraftItem => ({ product_id: "", product: "", qty: "1", price: "" });

export const emptyDraft = (): Draft => ({
  channel: "facebook",
  payment: "cod",
  customer_name: "",
  customer_phone: "",
  address: "",
  city: "",
  province: "",
  shipping_fee: "",
  discount: "",
  notes: "",
  campaign: "",
  items: [emptyItem()],
});

/**
 * Philippine mobile numbers in one form: "+63 917 123 4567", "639171234567", "9171234567" -> "09171234567".
 * Anything else is returned trimmed, so a landline or foreign number is kept as typed.
 */
export function normalizePhone(input: string) {
  const raw = input.trim();
  const digits = raw.replace(/\D/g, "");
  if (/^639\d{9}$/.test(digits)) return `0${digits.slice(2)}`;
  if (/^09\d{9}$/.test(digits)) return digits;
  if (/^9\d{9}$/.test(digits)) return `0${digits}`;
  return raw;
}

/** A readable order number for an encoded order: ENC-YYMMDD-XXXX (date in Manila time). */
export function makeRef(now = new Date(), random = Math.random) {
  const ph = new Date(now.getTime() + 8 * 3600_000);
  const d = ph.toISOString().slice(2, 10).replace(/-/g, "");
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let tail = "";
  for (let i = 0; i < 4; i++) tail += alphabet[Math.floor(random() * alphabet.length)];
  return `ENC-${d}-${tail}`;
}

/** Today's date in Manila as YYYY-MM-DD. */
export function todayManila(now = new Date()) {
  return new Date(now.getTime() + 8 * 3600_000).toISOString().slice(0, 10);
}

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean);

/**
 * Finds the product a buyer meant: exact SKU, exact name, then the name sharing the most words
 * (at least half of the product's words). Returns null when nothing is close enough.
 */
export function matchProduct(text: string, products: ProductOption[]): ProductOption | null {
  const t = text.trim().toLowerCase();
  if (!t) return null;
  const bySku = products.find((p) => p.sku && p.sku.toLowerCase() === t);
  if (bySku) return bySku;
  const byName = products.find((p) => p.name.toLowerCase() === t);
  if (byName) return byName;
  const tw = new Set(words(t));
  let best: ProductOption | null = null;
  let bestScore = 0;
  for (const p of products) {
    const pw = words(p.name);
    if (!pw.length) continue;
    const shared = pw.filter((w) => tw.has(w)).length;
    const score = shared / pw.length;
    if (shared > 0 && score >= 0.5 && score > bestScore) {
      best = p;
      bestScore = score;
    }
  }
  return best;
}
