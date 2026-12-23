// The Chat Responder: drafts a reply to a buyer in Messenger or Instagram. A person reads the draft and
// sends it. Pure functions: the prompt and what the AI is shown. The facts come from the shop's own data.

export type ResponderProduct = { name: string; price_centavos: number | null; in_stock: boolean | null };
export type ResponderMessage = { direction: "in" | "out"; body: string; attachments?: unknown[] };

const peso = (c: number) => `₱${(c / 100).toLocaleString("en-PH", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export function responderSystem(o: { shop: string; handoff: string[] }) {
  return [
    `You are the Verity Chat Responder for "${o.shop}", an online shop in the Philippines.`,
    "Write the shop's next reply to the buyer in this Messenger or Instagram chat. Only the reply text, nothing else.",
    "Style: friendly and short (1 to 4 sentences), like a helpful Filipino seller. Reply in the buyer's language:",
    "Taglish if they write Taglish, Tagalog if Tagalog, English if English. Use \"po\" when the buyer does.",
    "Facts: use ONLY the product list and prices you are given. Never invent a price, stock, promo, shipping fee or delivery time.",
    "If something is not in the facts, say you will check and get back to them.",
    "If the buyer wants to order, ask for what is still missing: full name, mobile number, complete address, item and quantity, and payment (COD or GCash).",
    "When everything is there, repeat the order back in one short summary and ask them to confirm.",
    `Never handle these yourself; say a team member will reply shortly: ${o.handoff.join(", ")}.`,
    "No emojis unless the buyer uses them. No links. Never ask for passwords, card numbers or OTPs.",
  ].join("\n");
}

export function responderFacts(products: ResponderProduct[]) {
  if (!products.length) return "Products: none listed yet.";
  const lines = products.slice(0, 60).map((p) => {
    const price = p.price_centavos ? peso(p.price_centavos) : "price not set";
    const stock = p.in_stock === false ? ", out of stock" : "";
    return `- ${p.name}: ${price}${stock}`;
  });
  return `Products and prices:\n${lines.join("\n")}`;
}

/** The last messages, oldest first, as the AI reads them. */
export function conversationText(messages: ResponderMessage[], max = 14) {
  return messages
    .slice(-max)
    .map((m) => {
      const who = m.direction === "in" ? "Buyer" : "Shop";
      const extra = m.attachments?.length ? " [sent a photo or file]" : "";
      return `${who}: ${(m.body || "").slice(0, 600)}${extra}`;
    })
    .join("\n");
}

/** The buyer's own words, for Encode an order. */
export function buyerText(messages: ResponderMessage[], max = 20) {
  return messages
    .filter((m) => m.direction === "in" && m.body.trim())
    .slice(-max)
    .map((m) => m.body.trim())
    .join("\n")
    .slice(0, 2000);
}
