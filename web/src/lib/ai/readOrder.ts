import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { ProductOption } from "@/lib/encode";
import type { Usage } from "@/lib/ai/runner";

// Reads one order out of a pasted chat and/or screenshots (chat, GCash or bank receipt).
// The AI only fills in a draft. A person checks it and presses Save; nothing is saved here.

// Three providers:
// - "anthropic" (default): Claude, paid per use. Needs ANTHROPIC_API_KEY.
// - "gemini": Google Gemini API. Set AI_PROVIDER=gemini and GEMINI_API_KEY (from Google AI Studio).
//   The free tier costs nothing but has daily limits, and Google may use free-tier content to improve
//   its products: the owner chose this knowingly. VERITY_AI_MODEL picks the model (default below).
// - "ollama": a free, open-source model running on your own computer or server (https://ollama.com).
//   Set AI_PROVIDER=ollama, OLLAMA_URL (default http://127.0.0.1:11434) and VERITY_AI_MODEL (a vision model, e.g. qwen2.5vl:7b).
export const PROVIDER = process.env.AI_PROVIDER === "ollama" ? "ollama" : process.env.AI_PROVIDER === "gemini" ? "gemini" : "anthropic";
export const OLLAMA_URL = (process.env.OLLAMA_URL || "http://127.0.0.1:11434").replace(/\/+$/, "");
const DEFAULT_MODEL = { ollama: "qwen2.5vl:7b", gemini: "gemini-flash-lite-latest", anthropic: "claude-opus-5-5" };
export const MODEL = process.env.VERITY_AI_MODEL || DEFAULT_MODEL[PROVIDER];

/** True when the server has an AI to read with: an Anthropic or Gemini API key, or AI_PROVIDER=ollama. */
export const aiEnabled = () =>
  PROVIDER === "ollama" || (PROVIDER === "gemini" ? Boolean(process.env.GEMINI_API_KEY) : Boolean(process.env.ANTHROPIC_API_KEY));

const OrderSchema = z.object({
  channel: z.enum(["facebook", "instagram", "tiktok", "shopee", "lazada", "website", "other"]),
  payment: z.enum(["cod", "prepaid", "cop", "credit_terms", "other"]),
  customer_name: z.string(),
  customer_phone: z.string(),
  address: z.string(),
  city: z.string(),
  province: z.string(),
  items: z.array(
    z.object({
      product: z.string(),
      product_id: z.string(),
      qty: z.number().int(),
      unit_price_pesos: z.number().nullable(),
    }),
  ),
  shipping_fee_pesos: z.number().nullable(),
  discount_pesos: z.number().nullable(),
  paid_amount_pesos: z.number().nullable(),
  payment_reference: z.string(),
  notes: z.string(),
  warnings: z.array(z.string()),
});
export type ReadOrderResult = z.infer<typeof OrderSchema>;

const SYSTEM = `You read orders for a Filipino online seller. The input is a customer chat (English, Tagalog or Taglish) and/or screenshots: chat screenshots, GCash, Maya or bank transfer receipts.
Return the ONE order being placed. Rules:
- Only use what is written or shown. Never guess a name, phone, address or price. Leave a field "" (or null for amounts) when it is not there.
- items: one entry per product. Match each to the seller's product list below when it clearly refers to one; then copy its id into product_id and its name into product, and use the list price unless the chat states another price. Otherwise product_id is "" and product is the name as written.
- qty: number of pieces ("2pcs", "dalawa" = 2). Default 1 when an item is ordered without a number.
- Amounts are in pesos as plain numbers (₱1,299.50 -> 1299.5).
- payment: "prepaid" when a transfer receipt is shown or the buyer says they already paid; "cod" when they ask for COD or nothing about payment is said; "cop" for pick up and pay.
- paid_amount_pesos and payment_reference: from a receipt (amount and reference number), else null and "".
- customer_phone: Philippine mobile as written. address: house/street/barangay; city and province separately when given.
- channel: guess from the look of the screenshot or the text (Messenger = facebook); "other" if unclear.
- warnings: short notes in English for the staff member, e.g. "Address has no barangay", "Receipt amount ₱1,000 does not match order total ₱1,149", "Two different phone numbers in the chat".
- notes: delivery instructions from the buyer (e.g. "call before delivery"), else "".`;

export type ReadImage = { media_type: "image/jpeg" | "image/png" | "image/webp" | "image/gif"; data: string };

const productList = (products: ProductOption[]) =>
  products
    .slice(0, 300)
    .map((p) => `- id=${p.id} | ${p.name}${p.sku ? ` | SKU ${p.sku}` : ""} | ₱${(p.price / 100).toFixed(2)}`)
    .join("\n");

const userText = (text: string, list: string) =>
  `Seller's product list:\n${list || "(empty)"}\n\nPasted chat:\n${text.trim() || "(none; read the screenshots)"}`;

/** Free path: an Ollama server. Same instructions and the same JSON shape as Claude. */
async function readWithOllama(text: string, images: ReadImage[], products: ProductOption[]) {
  let res: Response;
  try {
    res = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      signal: AbortSignal.timeout(180_000),
      body: JSON.stringify({
        model: MODEL,
        stream: false,
        format: z.toJSONSchema(OrderSchema),
        options: { temperature: 0 },
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: userText(text, productList(products)), images: images.map((i) => i.data) },
        ],
      }),
    });
  } catch {
    throw new Error("Could not reach the free AI (Ollama). Is it running? Use the free reader or type the order in.");
  }
  if (!res.ok) throw new Error(`The free AI (Ollama) said ${res.status}. Check that the model "${MODEL}" is pulled.`);
  const body = (await res.json()) as { model?: string; message?: { content?: string }; prompt_eval_count?: number; eval_count?: number };
  let parsed: ReadOrderResult;
  try {
    parsed = OrderSchema.parse(JSON.parse(body.message?.content ?? ""));
  } catch {
    throw new Error("The free AI reply was incomplete. Please try again or type the order in.");
  }
  return {
    result: parsed,
    usage: { model: `ollama:${body.model ?? MODEL}`, input_tokens: body.prompt_eval_count ?? 0, output_tokens: body.eval_count ?? 0 },
  };
}

/** Gemini API (REST, no extra package). Same instructions and the same JSON shape as Claude. */
async function readWithGemini(text: string, images: ReadImage[], products: ProductOption[]) {
  // Gemini accepts a subset of JSON Schema; "$schema" is not part of it.
  const { $schema: _drop, ...schema } = z.toJSONSchema(OrderSchema) as Record<string, unknown>;
  void _drop;
  const call = () =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" },
      signal: AbortSignal.timeout(45_000),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [{
          role: "user",
          parts: [
            ...images.map((i) => ({ inline_data: { mime_type: i.media_type, data: i.data } })),
            { text: userText(text, productList(products)) },
          ],
        }],
        generationConfig: { temperature: 0, responseMimeType: "application/json", responseJsonSchema: schema },
      }),
    });
  let res: Response;
  try {
    res = await call();
    // The free tier is sometimes briefly busy (503/500): wait a moment and try once more.
    if (res.status === 503 || res.status === 500) {
      await new Promise((r) => setTimeout(r, 1500));
      res = await call();
    }
  } catch {
    throw new Error("Could not reach the AI (Gemini). Use the free reader or type the order in.");
  }
  if (res.status === 429) throw new Error("The free AI (Gemini) hit its limit for now. Use the free reader, or try again later.");
  if (!res.ok) throw new Error(`The AI (Gemini) said ${res.status}. Use the free reader or type the order in.`);
  const body = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    modelVersion?: string;
  };
  let parsed: ReadOrderResult;
  try {
    const out = body.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    parsed = OrderSchema.parse(JSON.parse(out));
  } catch {
    throw new Error("The AI reply was incomplete. Please try again or type the order in.");
  }
  return {
    result: parsed,
    usage: {
      model: `gemini:${body.modelVersion ?? MODEL}`,
      input_tokens: body.usageMetadata?.promptTokenCount ?? 0,
      output_tokens: body.usageMetadata?.candidatesTokenCount ?? 0,
    },
  };
}

export async function readOrder(text: string, images: ReadImage[], products: ProductOption[]): Promise<{ result: ReadOrderResult; usage: Usage }> {
  if (PROVIDER === "ollama") return readWithOllama(text, images, products);
  if (PROVIDER === "gemini") return readWithGemini(text, images, products);
  const client = new Anthropic();
  const list = productList(products);

  const content: Anthropic.Beta.BetaContentBlockParam[] = images.map((img) => ({
    type: "image" as const,
    source: { type: "base64" as const, media_type: img.media_type, data: img.data },
  }));
  content.push({ type: "text", text: userText(text, list) });

  const response = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: betaZodOutputFormat(OrderSchema) },
    system: SYSTEM,
    messages: [{ role: "user", content }],
  });

  const usage = {
    model: response.model,
    input_tokens: response.usage.input_tokens + (response.usage.cache_read_input_tokens ?? 0) + (response.usage.cache_creation_input_tokens ?? 0),
    output_tokens: response.usage.output_tokens,
  };
  if (response.stop_reason === "refusal") throw new Error("The AI could not read this. Please type the order in.");
  if (!response.parsed_output) throw new Error("The AI reply was incomplete. Please try again or type the order in.");
  return { result: response.parsed_output, usage };
}
