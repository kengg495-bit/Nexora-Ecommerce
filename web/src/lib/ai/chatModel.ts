import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { MODEL, OLLAMA_URL, PROVIDER } from "@/lib/ai/readOrder";
import type { Usage } from "@/lib/ai/runner";

// A short plain-text reply for the team chat, from whichever AI the server uses (same settings as
// the order reader: AI_PROVIDER, keys and VERITY_AI_MODEL). Throws on any failure; the caller then
// answers with the plain facts instead, so the chat never goes silent.

export async function chatText(system: string, user: string): Promise<{ result: string; usage: Usage }> {
  const r = await ask(system, user);
  return { result: clean(r.result), usage: r.usage };
}

/** The same, answered as JSON in the given shape. The caller still checks what comes back. */
export const chatJson = (system: string, user: string, schema: Record<string, unknown>) => ask(system, user, schema);

async function ask(system: string, user: string, schema?: Record<string, unknown>): Promise<{ result: string; usage: Usage }> {
  if (PROVIDER === "ollama") {
    const res = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      signal: AbortSignal.timeout(60_000),
      body: JSON.stringify({
        model: MODEL, stream: false, options: { temperature: 0.3 }, ...(schema ? { format: schema } : {}),
        messages: [{ role: "system", content: system }, { role: "user", content: user }],
      }),
    });
    if (!res.ok) throw new Error(`ollama ${res.status}`);
    const b = (await res.json()) as { model?: string; message?: { content?: string }; prompt_eval_count?: number; eval_count?: number };
    return {
      result: b.message?.content ?? "",
      usage: { model: `ollama:${b.model ?? MODEL}`, input_tokens: b.prompt_eval_count ?? 0, output_tokens: b.eval_count ?? 0 },
    };
  }
  if (PROVIDER === "gemini") {
    const call = (seconds: number) => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" },
      signal: AbortSignal.timeout(seconds * 1000),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: { temperature: 0.3, maxOutputTokens: schema ? 1200 : 500, ...(schema ? { responseMimeType: "application/json", responseJsonSchema: schema } : {}) },
      }),
    });
    let res = await call(20);
    // Gemini is sometimes briefly busy: wait a moment and try once more.
    if (res.status === 503 || res.status === 500) {
      await new Promise((r) => setTimeout(r, 1200));
      res = await call(10);
    }
    if (!res.ok) throw new Error(`gemini ${res.status}`);
    const b = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number };
      modelVersion?: string;
    };
    return {
      result: b.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "",
      usage: {
        model: `gemini:${b.modelVersion ?? MODEL}`,
        input_tokens: b.usageMetadata?.promptTokenCount ?? 0,
        output_tokens: (b.usageMetadata?.candidatesTokenCount ?? 0) + (b.usageMetadata?.thoughtsTokenCount ?? 0),
      },
    };
  }
  const client = new Anthropic();
  const r = await client.messages.create({ model: MODEL, max_tokens: schema ? 1200 : 600, system, messages: [{ role: "user", content: user }] });
  const text = r.content.map((c) => (c.type === "text" ? c.text : "")).join("");
  return {
    result: text,
    usage: { model: r.model, input_tokens: r.usage.input_tokens, output_tokens: r.usage.output_tokens },
  };
}

function clean(s: string | undefined) {
  const t = String(s ?? "").replace(/\*\*/g, "").trim().slice(0, 1500);
  if (!t) throw new Error("empty reply");
  return t;
}
