// "Book in J&T": what the Chrome extension (extension/) or the clipboard hands to the J&T booking form. Pure, so it can be tested.

export const JT_PLACE_ORDER = "https://www.jtexpress.ph/placeOrder";

export type JtBooking = {
  orderId: string; businessId: string; ref: string; name: string;
  /** 10 digits after +63, or "" when it is not a Philippine mobile number. */
  phone: string;
  address: string;
  /** "" when unknown. The extension warns when J&T picks another city or province. */
  city: string; province: string;
  /** The order has only a city, no street. */
  noStreet: boolean;
  itemName: string; items: string; quantity: number;
  /** Pesos the rider collects, like "1250.50". "" unless the order is COD (the column also holds marketplace payouts and credit). */
  cod: string;
  /** What the goods are worth in pesos: the COD amount, else the prices on the order. "" when unknown. */
  worth: string;
  /** One line for J&T's own "Paste & Auto-fill" box (500 characters at most). */
  text: string;
};

export const JT_CATEGORIES = ["PARCEL", "ELECTRONIC", "DOCUMENT"] as const;

/** The sender comes from the shop's saved shipping details (see shipDetails.ts), or is typed on the card when there are none. */
export type JtSender = { name: string; phone: string; street: string; city: string; province: string };
export type JtParcel = { weight: string; goodsValue: string; category: string };
export const EMPTY_SENDER: JtSender = { name: "", phone: "", street: "", city: "", province: "" };

export type JtReady = JtBooking & JtParcel & { sender: { name: string; phone: string; address: string; city: string; province: string; text: string } };

type Order = {
  id: string; payment_method: string; province: string | null; external_ref: string | null; customer_name: string | null; customer_phone: string | null;
  address: string | null; city: string | null; collect_amount_centavos: number;
  order_items: { product_name: string; quantity: number; unit_price_centavos?: number }[];
};

const pesos = (centavos: number) => (centavos > 0 ? (centavos / 100).toFixed(2).replace(/\.00$/, "") : "");
export const oneLine = (s: string | null) => (s ?? "").replace(/\s+/g, " ").trim();

export function mobile10(phone: string | null): string {
  const m = /^(?:0|63)?(9\d{9})$/.exec((phone ?? "").replace(/\D/g, ""));
  return m ? m[1] : "";
}

/** The booking, or null when there is no buyer name or address to send to. */
export function jtBooking(o: Order, businessId: string): JtBooking | null {
  const name = oneLine(o.customer_name).replace(/,/g, "");
  const street = oneLine(o.address);
  const city = oneLine(o.city);
  const province = oneLine(o.province);
  if (!name || !(street || city)) return null;
  const address = street && city && !street.toLowerCase().includes(city.toLowerCase()) ? `${street}, ${city}` : street || city;
  const phone = mobile10(o.customer_phone);
  const centavos = o.payment_method === "cod" ? Number(o.collect_amount_centavos) || 0 : 0;
  const place = province && !address.toLowerCase().includes(province.toLowerCase()) ? province : "";
  return {
    orderId: o.id,
    businessId,
    ref: o.external_ref ?? "",
    name, phone, address, city, province,
    noStreet: !street,
    itemName: o.order_items.map((i) => i.product_name).join(", ").slice(0, 100),
    items: o.order_items.map((i) => `${i.quantity} × ${i.product_name}`).join(", "),
    quantity: o.order_items.reduce((n, i) => n + Number(i.quantity), 0) || 1,
    cod: pesos(centavos),
    worth: pesos(centavos || o.order_items.reduce((n, i) => n + i.quantity * (Number(i.unit_price_centavos) || 0), 0)),
    text: [name, phone && `0${phone}`, address, place].filter(Boolean).join(", ").slice(0, 500),
  };
}

/** Offer J&T only without a tracking number, not for another courier, and not for marketplace orders (Shopee, Lazada and TikTok book their own). */
export function canBookJt(o: { payment_method: string; courier: string | null; tracking_number: string | null }): boolean {
  return o.payment_method !== "marketplace" && !o.tracking_number && (!o.courier || /j\s*&\s*t|\bjnt\b/i.test(o.courier));
}

/** What is wrong with the sender, or "" when it is complete. */
export function senderProblem(s: JtSender): string {
  if (!oneLine(s.name).replace(/,/g, "") || ![s.street, s.city, s.province].every(oneLine)) return "Fill in all your sender details.";
  return mobile10(s.phone) ? "" : "Your mobile number should look like 09171234567.";
}

/** The full booking for the extension, or what is still missing. */
export function jtReady(b: JtBooking, sender: JtSender, parcel: JtParcel): JtReady | string {
  const name = oneLine(sender.name).replace(/,/g, "");
  const [street, city, province] = [sender.street, sender.city, sender.province].map(oneLine);
  const phone = mobile10(sender.phone);
  const problem = senderProblem(sender);
  if (problem) return problem;
  const weight = Number(parcel.weight);
  if (!(weight > 0 && weight <= 100)) return "Type the weight in kilos, like 0.5.";
  const goodsValue = Number(parcel.goodsValue);
  if (!(goodsValue > 0)) return "Type the value of the goods in pesos.";
  if (!(JT_CATEGORIES as readonly string[]).includes(parcel.category)) return "Pick the category.";
  const address = `${street}, ${city}`;
  return {
    ...b,
    weight: String(weight), goodsValue: String(goodsValue), category: parcel.category,
    sender: { name, phone, address, city, province, text: [name, `0${phone}`, address, province].join(", ").slice(0, 500) },
  };
}

/** A saved sender from this device, or an empty one when nothing usable was saved. */
export function readSender(saved: string | null): JtSender {
  try {
    const v = JSON.parse(saved ?? "") as Record<string, unknown>;
    return Object.fromEntries(Object.keys(EMPTY_SENDER).map((k) => [k, typeof v[k] === "string" ? v[k] : ""])) as JtSender;
  } catch {
    return EMPTY_SENDER;
  }
}
