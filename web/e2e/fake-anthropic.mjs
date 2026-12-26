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
    // A stand-in for Meta's Graph API (the Inbox). The Page token must arrive decrypted and intact.
    if (/^\/v\d+\.\d+\//.test(req.url)) {
      const u = new URL(req.url, "http://fake");
      res.writeHead(200, { "content-type": "application/json" });
      if (u.searchParams.get("access_token") !== "e2e-page-token") {
        console.log("graph: bad token", u.pathname);
        return res.end(JSON.stringify({ error: { message: "Invalid OAuth access token.", code: 190 } }));
      }
      if (u.pathname.endsWith("/me/messages")) {
        const m = JSON.parse(body || "{}");
        console.log("graph: send to", m.recipient?.id, JSON.stringify(m.message?.text ?? "").slice(0, 80));
        return res.end(JSON.stringify({ recipient_id: m.recipient?.id, message_id: "m.fake." + Date.now() }));
      }
      if (u.pathname.endsWith("/subscribed_apps")) return res.end(JSON.stringify({ success: true }));
      console.log("graph: profile", u.pathname);
      return res.end(JSON.stringify({ first_name: "Mika", last_name: "Test", name: "Mika Test", username: "mikatest" }));
    }
    const j = JSON.parse(body || "{}");
    // The Inbox's Chat Responder drafts a reply to a buyer.
    if (String(j.system ?? "").includes("Verity Chat Responder") || JSON.stringify(j.messages ?? []).includes("Verity Chat Responder")) {
      const draft = "Hi po! Available po ang Glow Serum, ₱599 each. Ilang piraso po? (fake AI)";
      res.writeHead(200, { "content-type": "application/json" });
      if (req.url === "/api/chat") return res.end(JSON.stringify({ model: j.model, message: { role: "assistant", content: draft }, done: true, prompt_eval_count: 5, eval_count: 5 }));
      return res.end(JSON.stringify({ id: "msg_fake_responder", type: "message", role: "assistant", model: j.model, stop_reason: "end_turn", stop_sequence: null, content: [{ type: "text", text: draft }], usage: { input_tokens: 5, output_tokens: 5 } }));
    }
    // The Verity Bot's AI seller answers as JSON. It always claims a full, confirmed order: Verity must keep only what the buyer typed.
    if (String(j.system ?? "").includes("You are the Verity Seller") || JSON.stringify(j.messages ?? []).includes("You are the Verity Seller")) {
      const sale = JSON.stringify({
        reply: "Sige po! Pahingi po ng details ninyo. (fake AI)", handoff: false, confirmed: true,
        order: { name: "Ana Reyes", phone: "0917 123 4567", address: "12 Rosas St, Brgy Uno, Pasig", payment: "COD", items: [{ product: "Glow Serum 30ml", qty: 2 }] },
      });
      res.writeHead(200, { "content-type": "application/json" });
      if (req.url === "/api/chat") return res.end(JSON.stringify({ model: j.model, message: { role: "assistant", content: sale }, done: true, prompt_eval_count: 2000, eval_count: 150 }));
      return res.end(JSON.stringify({ id: "msg_fake_seller", type: "message", role: "assistant", model: j.model, stop_reason: "end_turn", stop_sequence: null, content: [{ type: "text", text: sale }], usage: { input_tokens: 2000, output_tokens: 150 } }));
    }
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
