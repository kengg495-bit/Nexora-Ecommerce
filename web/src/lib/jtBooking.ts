// "Book in J&T": what the Chrome extension (extension/) or the clipboard hands to the J&T booking form. Pure, so it can be tested.

export const JT_PLACE_ORDER = "https://www.jtexpress.ph/placeOrder";

export type JtBooking = {
  orderId: string; ref: string; name: string;
  /** 10 digits after +63, or "" when it is not a Philippine mobile number. */
  phone: string;
  address: string;
  itemName: string; items: string; quantity: number;
  /** Pesos to collect, like "1250.50", or "" when nothing is collected. */
  cod: string;
  /** One line for J&T's own "Paste & Auto-fill" box (500 characters at most). */
  text: string;
};

type Order = {
  id: string; external_ref: string | null; customer_name: string | null; customer_phone: string | null;
  address: string | null; city: string | null; collect_amount_centavos: number;
  order_items: { product_name: string; quantity: number }[];
};

const oneLine = (s: string | null) => (s ?? "").replace(/\s+/g, " ").trim();

export function mobile10(phone: string | null): string {
  const m = /^(?:0|63)?(9\d{9})$/.exec((phone ?? "").replace(/\D/g, ""));
  return m ? m[1] : "";
}

/** The booking, or null when there is no buyer name or address to send to. */
export function jtBooking(o: Order): JtBooking | null {
  const name = oneLine(o.customer_name).replace(/,/g, "");
  const street = oneLine(o.address);
  const city = oneLine(o.city);
  if (!name || !(street || city)) return null;
  const address = street && city && !street.toLowerCase().includes(city.toLowerCase()) ? `${street}, ${city}` : street || city;
  const phone = mobile10(o.customer_phone);
  const centavos = Number(o.collect_amount_centavos) || 0;
  return {
    orderId: o.id,
    ref: o.external_ref ?? "",
    name, phone, address,
    itemName: o.order_items.map((i) => i.product_name).join(", ").slice(0, 100),
    items: o.order_items.map((i) => `${i.quantity} × ${i.product_name}`).join(", "),
    quantity: o.order_items.reduce((n, i) => n + Number(i.quantity), 0) || 1,
    cod: centavos > 0 ? (centavos / 100).toFixed(2).replace(/\.00$/, "") : "",
    text: [name, phone && `0${phone}`, address].filter(Boolean).join(", ").slice(0, 500),
  };
}

/** Offer J&T only when the order has no tracking number yet and is not meant for another courier. */
export function canBookJt(o: { courier: string | null; tracking_number: string | null }): boolean {
  return !o.tracking_number && (!o.courier || /j\s*&\s*t|\bjnt\b/i.test(o.courier));
}
