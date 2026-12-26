// End-to-end check of Verity Bot: the owner saves the shop's answers and tries the test chat.
// Run after inbox.cjs on the same backend (fake AI in e2e/fake-anthropic.mjs). Fake data only.
const { execFileSync } = require("child_process");
const { chromium } = require("playwright");

const U = process.env.E2E_URL ?? "http://localhost:3000";
const S = process.env.E2E_SHOTS ? process.env.E2E_SHOTS.replace(/\/?$/, "/") : null;
const DB = process.env.E2E_DB ?? "verity_e2e";
const errors = [];
const ok = (c, m) => { if (!c) throw new Error("FAILED: " + m); console.log("✓", m); };
const sql = (q) => execFileSync("psql", ["-q", "-t", "-A", "-v", "ON_ERROR_STOP=1", "-d", DB, "-c", q], { encoding: "utf8" }).trim();

(async () => {
  const browser = await chromium.launch();
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(U + "/login");
  await p.fill("#email", "owner@sunskin.ph"); await p.fill("#password", "demo12345");
  await p.click("button:has-text('Log in')");
  await p.waitForURL(/\/b\/[0-9a-f-]{36}$/);
  const bid = new URL(p.url()).pathname.split("/").pop();
  sql(`update public.products set selling_price_centavos = 59900, stock_tracked = false where business_id = '${bid}' and name = 'Glow Serum 30ml'`);
  const runs = () => Number(sql(`select count(*) from public.ai_runs where business_id = '${bid}' and agent = 'chat_responder'`));
  const before = runs();

  await p.click("a.nl:has-text('Verity Bot')");
  await p.waitForSelector("#bot-message");
  let n = 0;
  const ask = async (text) => {
    await p.fill("#bot-message", text);
    await p.press("#bot-message", "Enter");
    await p.waitForFunction((want) => document.querySelectorAll(".bubble.out").length === want, ++n);
    return p.textContent(".bubble.out >> nth=-1");
  };

  ok((await ask("May COD po ba?")).includes("Add how buyers can pay"), "a missing answer goes to the team and tells the owner what to add");
  await p.selectOption("#bot-style", "saver");
  await p.fill("#bot-payment", "COD at GCash po.");
  await p.click("button:has-text('Add a question')");
  await p.fill("#bot-ask-0", "legit, authentic");
  await p.fill("#bot-answer-0", "Yes po, legit na legit.");
  await p.click("button:has-text('Save answers')");
  await p.waitForSelector(".notice.ok:has-text('Saved')");
  let r = await ask("May COD po ba?");
  ok(r.includes("COD at GCash po.") && r.includes("no AI cost"), "the saved answer is used at once, without AI");
  ok((await ask("legit po ba kayo?")).includes("legit na legit"), "the shop's own question is answered");
  r = await ask("magkano po glow serum?");
  ok(r.includes("Glow Serum 30ml: ₱599") && r.includes("no AI cost"), "the price comes from Products, without AI: " + r);
  r = await ask("Hi po, ano po mga products nyo?");
  ok(r.includes("Sunblock SPF50: ₱399") && r.includes("no AI cost"), "the whole list is shown, without AI: " + r);
  ok((await ask("nasaan na po order ko")).includes("Passed to your team"), "a buyer's own order goes to a person");
  ok((await ask("pwede po ba sa buntis ang glow serum?")).includes("a health question"), "a health question goes to a person, never to the AI");
  r = await ask("pwede po ba sa buntis? may COD po ba?");
  ok(r.includes("COD at GCash po.") && r.includes("a health question"), "the part the shop has answered is still answered: " + r);
  ok(runs() === before, "none of these used the AI");
  r = await ask("maganda po ba ang glow serum sa oily skin?");
  ok(r.includes("(fake AI)") && r.includes("AI seller"), "a question it does not know goes to the AI");
  ok((await p.textContent("#bot-score")).includes("8 of 9"), "the score counts the replies without AI");
  if (S) await p.screenshot({ path: S + "bot.png", fullPage: true });

  // The AI seller takes a whole order; the fake AI claims every detail from the first message on.
  await p.selectOption("#bot-style", "ai");
  await p.click("button:has-text('Save answers')");
  await p.waitForSelector(".notice.ok:has-text('Saved')");
  await p.click("button:has-text('Start over')");
  n = 0;
  ok((await ask("Order po ako ng 2 glow serum, COD")).includes("(fake AI)"), "the AI seller does the talking");
  let order = await p.textContent("#bot-order");
  ok(order.includes("2 x Glow Serum 30ml") && !order.includes("Ana Reyes") && order.includes("full name"), "only what the buyer typed is kept: " + order);
  r = await ask("Ana Reyes 0917 555 0142 12 Rosas St, Brgy Uno, Pasig");
  ok(r.includes("Total: ₱1,198") && r.includes("Tama po ba lahat?"), "Verity writes the summary and total: " + r);
  ok((await ask("opo tama po")).includes("Kumpleto na ang order"), "the buyer's yes completes the order");
  order = await p.textContent("#bot-order");
  ok(order.includes("Order complete") && order.includes("09175550142"), "the order is complete: " + order);
  ok((await p.inputValue("#bot-city")) === "Pasig" && (await p.inputValue("#bot-province")) === "Metro Manila", "the city and province are filled in to check");
  await p.fill("#bot-fee", "80");
  await p.click("button:has-text('Save to Orders')");
  await p.waitForSelector("#bot-order .notice.ok:has-text('Saved as')");
  const ref = (await p.textContent("#bot-order .notice.ok b")).trim();
  const saved = sql(`select o.customer_phone || '|' || o.city || '|' || o.payment_method || '|' || o.collect_amount_centavos || '|' || i.quantity from public.orders o join public.order_items i on i.order_id = o.id where o.business_id = '${bid}' and o.external_ref = '${ref}'`);
  ok(saved === "09175550142|Pasig|cod|127800|2", "the chat order is in Orders with the right COD amount: " + saved);
  if (S) await p.screenshot({ path: S + "bot-seller.png", fullPage: true });

  await p.setViewportSize({ width: 375, height: 800 });
  await p.reload();
  await p.waitForSelector("#bot-message");
  ok((await p.inputValue("#bot-payment")) === "COD at GCash po.", "the answers are still there after a reload");
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "it fits a phone");
  if (S) await p.screenshot({ path: S + "bot-phone.png", fullPage: true });

  ok(errors.length === 0, "no browser errors" + (errors.length ? ": " + errors.join(" | ") : ""));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
