// A stand-in for the Anthropic API, for the encode e2e check only. Answers every /v1/messages call
// with a fixed structured order so the full flow can be tested without a real key or cost.
// Run: node e2e/fake-anthropic.mjs   (listens on :4555; start the app with ANTHROPIC_BASE_URL=http://127.0.0.1:4555)
// It also answers Ollama's /api/chat, to test AI_PROVIDER=ollama with OLLAMA_URL=http://127.0.0.1:4555.
import http from "node:http";
const order = {
  channel: "facebook", payment: "prepaid", customer_name: "Lia Cruz", customer_phone: "+63 917 123 4567",
  address: "12 Mabini St, Brgy. San Roque", city: "Quezon City", province: "Metro Manila",
  items: [{ product: "Glow Serum", product_id: "", qty: 2, unit_price_pesos: null }, { product: "Lip Tint", product_id: "", qty: 1, unit_price_pesos: 250 }],
  shipping_fee_pesos: 50, discount_pesos: null, paid_amount_pesos: 1498, payment_reference: "GC12345",
  notes: "Call before delivery", warnings: ["Receipt amount matches the order total"],
};
http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    const j = JSON.parse(body || "{}");
    const hasImage = JSON.stringify(j.messages ?? []).includes('"type":"image"');
    console.log("call", req.url, "model", j.model, "image", hasImage);
    res.writeHead(200, { "content-type": "application/json" });
    // The Verity AI team chat asks for plain text, not an order.
    const chat = String(j.system ?? "").includes("Verity team chat") || JSON.stringify(j.messages ?? []).includes("Verity team chat");
    const reply = "Sige boss! Verity AI here, checking the facts for you. (fake AI)";
    if (chat && req.url === "/api/chat") return res.end(JSON.stringify({ model: j.model, message: { role: "assistant", content: reply }, done: true, prompt_eval_count: 5, eval_count: 5 }));
    if (chat) return res.end(JSON.stringify({ id: "msg_fake_chat", type: "message", role: "assistant", model: j.model, stop_reason: "end_turn", stop_sequence: null, content: [{ type: "text", text: reply }], usage: { input_tokens: 5, output_tokens: 5 } }));
    if (req.url === "/api/chat") {
      const images = (j.messages ?? []).some((m) => m.images?.length);
      console.log("ollama", j.model, "schema", Boolean(j.format), "images", images);
      return res.end(JSON.stringify({ model: j.model, message: { role: "assistant", content: JSON.stringify(order) }, done: true, prompt_eval_count: 12, eval_count: 34 }));
    }
    res.end(JSON.stringify({
      id: "msg_fake", type: "message", role: "assistant", model: j.model, stop_reason: "end_turn", stop_sequence: null,
      content: [{ type: "text", text: JSON.stringify(order) }],
      usage: { input_tokens: 10, output_tokens: 10 },
    }));
  });
}).listen(4555, "127.0.0.1");
