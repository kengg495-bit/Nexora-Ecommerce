// End-to-end check of the auto-reply: a buyer writes to a connected Page and the bot answers by itself.
// Run after inbox.cjs and bot.cjs on the same backend: it uses their Page, prices and answers. Fake data only.
const { execFileSync } = require("child_process");
const { createHmac } = require("crypto");
const { chromium } = require("playwright");

const U = process.env.E2E_URL ?? "http://localhost:3000";
const S = process.env.E2E_SHOTS ? process.env.E2E_SHOTS.replace(/\/?$/, "/") : null;
const DB = process.env.E2E_DB ?? "verity_e2e";
const errors = [];
const ok = (c, m) => { if (!c) throw new Error("FAILED: " + m); console.log("✓", m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sql = (q) => execFileSync("psql", ["-q", "-t", "-A", "-v", "ON_ERROR_STOP=1", "-d", DB, "-c", q], { encoding: "utf8" }).trim();

let n = 0;
async function deliver(message, buyer, echo = false) {
  const at = Date.now();
  const [from, to] = echo ? ["e2e-page-1", buyer] : [buyer, "e2e-page-1"];
  const body = JSON.stringify({ object: "page", entry: [{ id: "e2e-page-1", time: at, messaging: [{ sender: { id: from }, recipient: { id: to }, timestamp: at, message: { mid: `m.auto.${++n}`, is_echo: echo, ...message } }] }] });
  const r = await fetch(U + "/api/meta/webhook", {
    method: "POST", body, headers: { "content-type": "application/json", "x-hub-signature-256": "sha256=" + createHmac("sha256", "e2e-meta-secret").update(body).digest("hex") },
  });
  if (r.status !== 200) throw new Error("webhook answered " + r.status);
}
const B = "e2e-auto-1";
const thread = `(select id from public.inbox_threads where external_user_id = '${B}')`;
const replies = () => Number(sql(`select count(*) from public.inbox_messages where direction = 'out' and by_ai and sent_by is null and thread_id = ${thread}`));
const lastReply = () => sql(`select body from public.inbox_messages where direction = 'out' and thread_id = ${thread} order by created_at desc limit 1`);
/** Waits until the bot has sent this many replies and nothing is left in the queue. */
async function settled(want) {
  for (let i = 0; i < 50; i++) {
    if (replies() >= want && sql("select count(*) from public.bot_jobs") === "0") break;
    await sleep(500);
  }
  return replies();
}

(async () => {
  const browser = await chromium.launch();
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(U + "/login");
  await p.fill("#email", "owner@sunskin.ph"); await p.fill("#password", "demo12345");
  await p.click("button:has-text('Log in')");
  await p.waitForURL(/\/b\/[0-9a-f-]{36}$/);
  const base = new URL(p.url()).pathname;

  await deliver({ text: "Hi po" }, "e2e-auto-off");
  await sleep(6000);
  ok(sql(`select count(*) from public.inbox_messages m join public.inbox_threads t on t.id = m.thread_id where t.external_user_id = 'e2e-auto-off'`) === "1", "while the switch is off, nobody is answered");

  await p.goto(U + base + "/bot", { waitUntil: "networkidle" });
  ok(!(await p.isChecked("#bot-auto")), "the bot is off by default");
  await p.check("#bot-auto");
  await p.fill("#bot-budget", "300");
  await p.click("form:has(#bot-auto) button:has-text('Save')");
  await p.waitForSelector(".notice.ok:has-text('The bot answers new buyer messages now')");
  if (S) await p.screenshot({ path: S + "auto-switch.png", fullPage: true });

  // Two quick messages, the first delivered twice by Meta: one answer to both.
  const first = { mid: "m.auto.first", text: "Order po ako ng 2 glow serum, COD" };
  await deliver(first, B);
  await deliver(first, B);
  await deliver({ text: "Ana Reyes 0917 555 0142 12 Rosas St, Brgy Uno, Pasig" }, B);
  ok((await settled(1)) === 1, "several quick messages get one answer: " + replies());
  ok(lastReply().includes("Total: ₱1,198") && lastReply().includes("Tama po ba lahat?"), "it is the order summary: " + lastReply());

  // Meta sends the bot's own reply back: the bot must not take it for a person.
  await deliver({ mid: sql(`select external_id from public.inbox_messages where direction = 'out' and thread_id = ${thread}`), text: lastReply() }, B, true);
  await deliver({ text: "opo tama po" }, B);
  ok((await settled(2)) === 2 && lastReply().includes("Kumpleto na ang order"), "the buyer's yes completes the order");
  ok(Number(sql("select replies from public.bot_usage")) === 2, "replies are counted");

  // A person checks and saves the order.
  await p.goto(U + base + "/inbox");
  ok((await p.textContent(`.inbox-item:has-text('Order to save')`)).includes("Mika Test"), "the list shows an order to save");
  await p.click(".inbox-item:has-text('Order to save')");
  await p.waitForSelector("#bot-order");
  ok((await p.textContent("#bot-line")).includes("Bot is answering"), "the chat says the bot is answering");
  ok((await p.textContent(".inbox-msgs")).includes("sent by the bot"), "its replies are marked");
  if (S) await p.screenshot({ path: S + "auto-order.png", fullPage: true });
  await p.fill("#bot-fee", "80");
  await p.click("#bot-order button:has-text('Save to Orders')");
  // bot.cjs saved the same buyer's order before, so Verity warns first.
  await p.click("#bot-order button:has-text('Save as a new order')");
  await p.waitForSelector("#bot-order [role=status]:has-text('Saved as')");
  const ref = sql(`select bot_order_ref from public.inbox_threads where id = ${thread}`);
  ok(sql(`select collect_amount_centavos from public.orders where external_ref = '${ref}'`) === "127800", "the order is in Orders with the right COD amount");

  // A photo or file goes to a person (a file here: a fake photo link would log a browser error).
  await deliver({ attachments: [{ type: "file", payload: { url: "https://example.invalid/a.pdf" } }] }, B);
  await settled(3);
  ok(sql(`select bot_needs from public.inbox_threads where id = ${thread}`).includes("photo"), "a file asks for a person");

  // A person takes over: the bot is quiet until Resume.
  await p.fill("#inbox-reply", "Ako na po dito, salamat!");
  await p.click(".inbox-reply button:has-text('Send')");
  await p.waitForSelector("#bot-line:has-text('Bot paused')");
  const before = replies();
  await deliver({ text: "may COD po ba?" }, B);
  await sleep(7000);
  ok(replies() === before, "the bot is quiet after a person replied");
  await p.click("#bot-line button:has-text('Resume bot')");
  await p.waitForSelector("#bot-line:has-text('Bot is answering')");
  await deliver({ text: "may COD po ba kayo?" }, B);
  ok((await settled(before + 1)) === before + 1, "after Resume it answers again");

  // The server stopped halfway: the message is saved, the job is left behind, and the timer's call answers it.
  sql(`insert into public.inbox_messages (business_id, thread_id, direction, external_id, body) select business_id, id, 'in', 'm.auto.stuck', 'magkano po ang glow serum?' from public.inbox_threads where id = ${thread}`);
  sql(`insert into public.bot_jobs (thread_id, business_id, run_after, lock_id, locked_until) select id, business_id, now() - interval '5 minutes', gen_random_uuid(), now() - interval '1 minute' from public.inbox_threads where id = ${thread}`);
  const timer = (key) => fetch(U + "/api/cron/bot", { headers: { authorization: "Bearer " + key } });
  ok((await timer("wrong")).status === 401, "the job route refuses a wrong key");
  ok((await timer("e2e-cron")).status === 200 && (await settled(before + 2)) === before + 2, "a stuck chat is answered after the timer's call");

  // Leave it off.
  await p.goto(U + base + "/bot", { waitUntil: "networkidle" });
  await p.uncheck("#bot-auto");
  await p.click("form:has(#bot-auto) button:has-text('Save')");
  await p.waitForSelector(".notice.ok:has-text('does not answer buyers')");
  ok(errors.length === 0, "no browser errors" + (errors.length ? ": " + errors.join(" | ") : ""));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
