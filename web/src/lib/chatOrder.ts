// Turns the order the AI seller took in a chat into the same draft a person fills in at "Encode an order",
// so it is saved by the same checks (duplicates, COD risk). Pure, so it can be tested.
import { missingFrom, type SellerOrder } from "./ai/seller.ts";
import { emptyDraft, type Draft } from "./encode.ts";
import { splitAddress } from "./freeReader.ts";

export type ChatProduct = { id: string; name: string; price: number };

export function draftFromChat(order: SellerOrder, products: ChatProduct[], checked: { fee: string; city: string; province: string }): { draft: Draft; total: number } | { error: string } {
  if (missingFrom(order).length) return { error: "This order is not complete yet." };
  const items = order.items.map((i) => ({ i, p: products.find((x) => x.name === i.product) }));
  const gone = items.find((x) => !x.p || x.p.price <= 0);
  if (gone) return { error: `${gone.i.product} is no longer in Products with a price.` };
  // When the person corrects the place, the words taken out for it may have been part of the street: keep them all.
  const read = splitAddress(order.address);
  const same = read.city.toLowerCase() === checked.city.toLowerCase() && read.province.toLowerCase() === checked.province.toLowerCase();
  const cod = order.payment === "COD";
  return {
    total: items.reduce((n, { i, p }) => n + i.qty * (p?.price ?? 0), 0),
    draft: {
      ...emptyDraft(),
      address: same ? read.address : order.address,
      city: checked.city,
      province: checked.province,
      // Not "prepaid": they said how they will pay, nobody has seen the money yet.
      payment: cod ? "cod" : "other",
      customer_name: order.name,
      customer_phone: order.phone,
      shipping_fee: checked.fee,
      notes: ["From the Verity Bot chat", cod ? "" : `Will pay by ${order.payment}, not yet paid`].filter(Boolean).join(" · "),
      items: items.map(({ i, p }) => ({ product_id: p?.id ?? "", product: i.product, qty: String(i.qty), price: ((p?.price ?? 0) / 100).toFixed(2) })),
    },
  };
}
