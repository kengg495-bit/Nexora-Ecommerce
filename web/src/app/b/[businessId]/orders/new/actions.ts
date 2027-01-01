"use server";

import Anthropic from "@anthropic-ai/sdk";
import { revalidatePath } from "next/cache";
import { requireMembership, CAN_WRITE } from "@/lib/auth";
import { assessCodRisk, type CodRisk } from "@/lib/ai/codRiskCheck";
import { aiEnabled, readOrder, type ReadImage } from "@/lib/ai/readOrder";
import { AgentBlocked, runAgent } from "@/lib/ai/runner";
import { cleanCampaign } from "@/lib/adsAnalyst";
import { RISK_LABEL } from "@/lib/codRisk";
import { makeRef, matchProduct, normalizePhone, todayManila, type Draft, type ProductOption } from "@/lib/encode";
import { centavosToInput, parseMoney } from "@/lib/money";

const MAX_TEXT = 8000;
const MAX_IMAGES = 3;
const MAX_IMAGE_B64 = 1_200_000; // about 900 KB per picture; the page shrinks pictures before sending
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;

async function loadProducts(supabase: Awaited<ReturnType<typeof requireMembership>>["supabase"], businessId: string) {
  const { data } = await supabase
    .from("products")
    .select("id, name, sku, selling_price_centavos")
    .eq("business_id", businessId)
    .eq("is_active", true)
    .order("name")
    .limit(1000);
  return (data ?? []).map((p) => ({ id: p.id, name: p.name, sku: p.sku, price: Number(p.selling_price_centavos) })) as ProductOption[];
}

export type ReadResult =
  | { ok: true; draft: Draft; warnings: string[]; paid: string; reference: string }
  | { ok: false; error: string };

/** Lets the AI fill in the form from a chat and/or screenshots. Saves nothing. */
export async function readOrderAction(businessId: string, text: string, images: ReadImage[]): Promise<ReadResult> {
  const { supabase, role, business } = await requireMembership(businessId);
  if (!CAN_WRITE.includes(role)) return { ok: false, error: "Your role can view orders but not add them." };
  if (!aiEnabled()) return { ok: false, error: "The AI reader is not switched on yet. Type the order in below." };
  const t = String(text ?? "").slice(0, MAX_TEXT);
  const imgs = Array.isArray(images) ? images.slice(0, MAX_IMAGES) : [];
  for (const img of imgs) {
    if (!IMAGE_TYPES.includes(img?.media_type) || typeof img.data !== "string" || img.data.length > MAX_IMAGE_B64) {
      return { ok: false, error: "One of the pictures is too big or not an image. Try a smaller screenshot." };
    }
  }
  if (!t.trim() && !imgs.length) return { ok: false, error: "Paste the chat or add a screenshot first." };

  // Start loading the product list now, while the AI checks run, instead of one after the other.
  const productsP = loadProducts(supabase, businessId);
  productsP.catch(() => {}); // if the AI checks stop us first, this is never awaited
  let r;
  let products: ProductOption[] = [];
  try {
    r = await runAgent({ supabase, businessId, plan: business.plan, agent: "order_encoder" }, async () => {
      products = await productsP;
      return readOrder(t, imgs, products);
    });
  } catch (e) {
    if (e instanceof AgentBlocked) return { ok: false, error: e.message };
    if (e instanceof Anthropic.RateLimitError) return { ok: false, error: "The AI is busy. Wait a minute and try again." };
    if (e instanceof Anthropic.APIError) return { ok: false, error: "The AI reader is not available right now. Type the order in below." };
    return { ok: false, error: e instanceof Error ? e.message : "Could not read this order." };
  }

  const byId = new Map(products.map((p) => [p.id, p]));
  const pesos = (n: number | null) => (n === null || n === undefined ? "" : centavosToInput(parseMoney(n) ?? 0));
  const items = r.items
    .filter((i) => i.product.trim())
    .map((i) => {
      const p = byId.get(i.product_id) ?? matchProduct(i.product, products);
      return {
        product_id: p?.id ?? "",
        product: p?.name ?? i.product.trim(),
        qty: String(Math.max(1, i.qty || 1)),
        price: i.unit_price_pesos !== null ? pesos(i.unit_price_pesos) : p ? centavosToInput(p.price) : "",
      };
    });
  const draft: Draft = {
    channel: r.channel,
    payment: r.payment,
    customer_name: r.customer_name.trim(),
    customer_phone: normalizePhone(r.customer_phone),
    address: r.address.trim(),
    city: r.city.trim(),
    province: r.province.trim(),
    shipping_fee: pesos(r.shipping_fee_pesos),
    discount: pesos(r.discount_pesos),
    notes: [r.notes.trim(), r.payment_reference ? `Payment ref ${r.payment_reference}` : ""].filter(Boolean).join(" · "),
    campaign: "",
    items: items.length ? items : [{ product_id: "", product: "", qty: "1", price: "" }],
  };
  const warnings = [...r.warnings];
  if (items.some((i) => !i.product_id)) warnings.push("Some items are not in your product list yet. They will be added as new products.");
  return { ok: true, draft, warnings, paid: pesos(r.paid_amount_pesos), reference: r.payment_reference };
}

/** COD Risk Check for the order on screen. Saves nothing; null when it does not apply or is off. */
export async function checkCodRiskAction(businessId: string, draft: Draft): Promise<CodRisk | null> {
  const { supabase, role, business } = await requireMembership(businessId);
  if (!CAN_WRITE.includes(role)) return null;
  try {
    return await assessCodRisk(supabase, businessId, business.name, draft);
  } catch {
    return null; // the check is a helper; it never blocks encoding
  }
}

export type Duplicate = { id: string; ref: string; date: string; name: string | null };
export type SaveResult =
  | { ok: true; ref: string; risk: CodRisk | null; tagLost?: boolean }
  | { ok: false; error: string; duplicates?: Duplicate[] };

/** Saves the checked order. Warns first when the same buyer ordered in the last 7 days. */
export async function saveEncodedOrder(businessId: string, draft: Draft, confirmDuplicate: boolean): Promise<SaveResult> {
  const { supabase, role, business } = await requireMembership(businessId);
  if (!CAN_WRITE.includes(role)) return { ok: false, error: "Your role can view orders but not add them." };

  const name = String(draft.customer_name ?? "").trim();
  const phone = normalizePhone(String(draft.customer_phone ?? ""));
  if (!name) return { ok: false, error: "Enter the buyer's name." };
  if (!phone) return { ok: false, error: "Enter the buyer's phone number." };
  if (!String(draft.address ?? "").trim()) return { ok: false, error: "Enter the delivery address." };

  let items, shipping: number, discount: number;
  try {
    items = (draft.items ?? [])
      .filter((i) => String(i.product ?? "").trim())
      .map((i) => {
        const qty = Number(i.qty);
        if (!Number.isInteger(qty) || qty < 1 || qty > 10000) throw new Error(`Check the quantity of ${i.product}.`);
        const price = parseMoney(i.price);
        if (price === null || price < 0) throw new Error(`Enter the price of ${i.product}.`);
        return { product_id: i.product_id || null, product: String(i.product).trim().slice(0, 200), qty, unit_price: price };
      });
    shipping = parseMoney(draft.shipping_fee) ?? 0;
    discount = parseMoney(draft.discount) ?? 0;
    if (shipping < 0 || discount < 0) throw new Error("Amounts cannot be negative.");
  } catch (e) {
    return { ok: false, error: e instanceof Error && !e.message.startsWith("not an amount") ? e.message : "Type amounts like 1299.50" };
  }
  if (!items.length) return { ok: false, error: "Add at least one item." };

  if (!confirmDuplicate) {
    const since = new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10);
    const { data: dupes } = await supabase
      .from("orders")
      .select("id, external_ref, order_date, customer_name")
      .eq("business_id", businessId)
      .eq("customer_phone", phone)
      .gte("order_date", since)
      .neq("status", "cancelled")
      .order("order_date", { ascending: false })
      .limit(5);
    if (dupes?.length) {
      return {
        ok: false,
        error: "This buyer already has an order this week. Is this a new order?",
        duplicates: dupes.map((d) => ({ id: d.id, ref: d.external_ref, date: d.order_date, name: d.customer_name })),
      };
    }
  }

  // COD Risk Check runs before saving, so a new buyer is not counted as their own history.
  let risk: CodRisk | null = null;
  try {
    risk = await assessCodRisk(supabase, businessId, business.name, { ...draft, customer_phone: phone });
  } catch {
    risk = null; // never block saving because of the helper
  }

  const ref = makeRef();
  const { data: orderId, error } = await supabase.rpc("encode_order_with_followups", {
    p_business_id: businessId,
    p_order: {
      ref,
      date: todayManila(),
      channel: draft.channel,
      payment: draft.payment,
      customer_name: name,
      customer_phone: phone,
      address: draft.address,
      city: draft.city,
      province: draft.province,
      shipping_fee_charged: shipping,
      discount,
      notes: draft.notes,
    },
    p_items: items,
  });
  if (error) return { ok: false, error: error.code === "23505" ? "Please press Save again." : "Could not save the order." };

  // The order is saved either way; the form says so when only the tag is missing.
  let tagLost = false;
  const campaign = cleanCampaign(draft.campaign);
  if (campaign) {
    const { data: tagged, error: tagError } = await supabase.from("orders").update({ campaign })
      .eq("business_id", businessId).eq("external_ref", ref).select("id");
    tagLost = Boolean(tagError) || !tagged?.length;
  }

  // A risky COD order goes to the AI feed. "Ask me first": the order waits as Pending until a person
  // confirms with the buyer ("Buyer said YES" makes it Confirmed). "Do it and tell me": the order stays
  // Confirmed and the feed only informs. The helper never messages the buyer by itself.
  if (risk && risk.level !== "low" && typeof orderId === "string") {
    const ask = risk.mode !== "auto";
    const { error: feedError } = await supabase.from("ai_actions").insert({
      business_id: businessId,
      agent: "cod_risk",
      kind: "cod_confirm",
      status: ask ? "needs_ok" : "info",
      audience: "team",
      title: `${RISK_LABEL[risk.level]}: confirm ${ref} with ${name} before shipping`.slice(0, 200),
      detail: `Message to send: ${risk.message}`.slice(0, 2000),
      why: risk.reasons.join(" ").slice(0, 2000),
      ref_table: "orders",
      ref_id: orderId,
    });
    if (feedError) {
      risk = null; // the order is saved; only the reminder is missing, so do not point to the feed
    } else if (ask) {
      await supabase.from("orders").update({ status: "pending" }).eq("id", orderId).eq("business_id", businessId).eq("status", "confirmed");
    }
  }
  revalidatePath(`/b/${businessId}`, "layout");
  return { ok: true, ref, risk, tagLost };
}
