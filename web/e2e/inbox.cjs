// End-to-end check of the Inbox (Messenger and Instagram chats), against e2e/fake-anthropic.mjs, which
// also stands in for Meta's Graph API. Run after phase3.cjs on the same backend. Fake data only.
// Needs the app started with the test META_* settings and TOKEN_ENCRYPTION_KEY from .github/workflows/ci.yml.
const { execFileSync } = require("child_process");
const { createHmac, createCipheriv, randomBytes } = require("crypto");
const { chromium } = require("playwright");

const U = process.env.E2E_URL ?? "http://localhost:3000";
const S = process.env.E2E_SHOTS ? process.env.E2E_SHOTS.replace(/\/?$/, "/") : null;
const DB = process.env.E2E_DB ?? "verity_e2e";
const APP_SECRET = "e2e-meta-secret";
const KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const errors = [];
const ok = (c, m) => { if (!c) throw new Error("FAILED: " + m); console.log("✓", m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sql = (q) => execFileSync("psql", ["-q", "-t", "-A", "-v", "ON_ERROR_STOP=1", "-d", DB, "-c", q], { encoding: "utf8" }).trim();

// Same format as web/src/lib/meta/tokens.ts.
function encrypt(token) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", Buffer.from(KEY, "hex"), iv);
  const data = Buffer.concat([c.update(token, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
}

async function webhook(payload, sign = true) {
  const body = JSON.stringify(payload);
  const headers = { "content-type": "application/json" };
  if (sign) headers["x-hub-signature-256"] = "sha256=" + createHmac("sha256", APP_SECRET).update(body).digest("hex");
  const r = await fetch(U + "/api/meta/webhook", { method: "POST", headers, body });
  return r.status;
}
const buyerMessage = (mid, text, at = Date.now()) => ({
  object: "page",
  entry: [{ id: "e2e-page-1", time: at, messaging: [{ sender: { id: "e2e-buyer-1" }, recipient: { id: "e2e-page-1" }, timestamp: at, message: { mid, text } }] }],
});

(async () => {
  // Meta's one-time webhook check, and unsigned deliveries.
  let r = await fetch(U + "/api/meta/webhook?hub.mode=subscribe&hub.verify_token=e2e-verify&hub.challenge=4242");
  ok(r.status === 200 && (await r.text()) === "4242", "Meta's webhook check is answered");
  r = await fetch(U + "/api/meta/webhook?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=4242");
  ok(r.status === 403, "a wrong verify token is refused");
  ok((await webhook(buyerMessage("m.e2e.fake", "fake"), false)) === 401, "an unsigned delivery is refused");

  const browser = await chromium.launch();
  const c = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await c.newPage();
  p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  p.on("pageerror", (e) => errors.push(String(e)));

  await p.goto(U + "/login");
  await p.fill("#email", "owner@sunskin.ph"); await p.fill("#password", "demo12345");
  await p.click("button:has-text('Log in')");
  await p.waitForURL(/\/b\/[0-9a-f-]{36}$/);
  const base = new URL(p.url()).pathname;
  const bid = base.split("/").pop();

  // Before a Page is connected: the empty state invites the owner to connect one.
  await p.click("a.nl:has-text('Inbox')");
  await p.waitForURL("**/inbox");
  ok((await p.textContent("main")).includes("Connect Facebook Page"), "the owner is invited to connect a Page");
  if (S) await p.screenshot({ path: S + "inbox-empty.png", fullPage: true });

  // What Facebook's window would leave behind: a connection and its encrypted token.
  const connId = sql(`insert into public.channel_connections (business_id, platform, external_id, page_id, name)
    values ('${bid}', 'facebook', 'e2e-page-1', 'e2e-page-1', 'Sun Skin PH') returning id`);
  sql(`insert into public.channel_tokens (connection_id, token_cipher) values ('${connId}', '${encrypt("e2e-page-token")}')`);

  // A buyer writes; the same delivery twice is filed once.
  const first = buyerMessage("m.e2e.1", "Hi po! Magkano Glow Serum? Order ako 2. Mika Test 0917 555 3001, 12 Mabini St, Antipolo, Rizal. COD po");
  ok((await webhook(first)) === 200, "a signed delivery is accepted");
  ok((await webhook(first)) === 200, "the same delivery again is accepted too");
  let named = "";
  for (let i = 0; i < 20 && named !== "Mika Test"; i++) {
    await sleep(500);
    named = sql(`select coalesce(customer_name, '') from public.inbox_threads where external_user_id = 'e2e-buyer-1'`);
  }
  ok(named === "Mika Test", "the buyer's name came from Meta");
  ok(sql(`select count(*) from public.inbox_messages m join public.inbox_threads t on t.id = m.thread_id where t.external_user_id = 'e2e-buyer-1'`) === "1", "the same message is filed once");

  await p.reload();
  ok((await p.textContent(".inbox-list")).includes("Mika Test"), "the chat shows in the Inbox");
  ok((await p.textContent("nav.side")).match(/Inbox\s*1/) !== null, "the menu shows 1 unread chat");
  await p.click(".inbox-item:has-text('Mika Test')");
  await p.waitForSelector(".bubble.in:has-text('Magkano Glow Serum')");
  ok((await p.textContent(".inbox-head")).includes("left to reply"), "the 24-hour reply window is shown");

  // The Chat Responder drafts; a person sends.
  await p.click("button:has-text('Draft with AI')");
  await p.waitForFunction(() => document.querySelector("#inbox-reply")?.value.includes("(fake AI)"));
  ok((await p.textContent(".inbox-reply")).includes("Drafted by the Chat Responder"), "the AI draft is marked for checking");
  if (S) await p.screenshot({ path: S + "inbox-draft.png", fullPage: true });
  await p.click(".inbox-reply button:has-text('Send')");
  await p.waitForSelector(".bubble.out:has-text('Available po ang Glow Serum')");
  ok((await p.textContent(".bubble.out")).includes("drafted by AI"), "the sent reply shows it was drafted by AI");
  ok(sql(`select count(*) from public.inbox_messages where direction = 'out' and by_ai and external_id like 'm.fake.%'`) === "1", "the reply went to Meta with the decrypted Page token");
  ok(sql(`select unread from public.inbox_threads where external_user_id = 'e2e-buyer-1'`) === "0", "opening and replying clears unread");

  // A typed reply too.
  await p.fill("#inbox-reply", "Salamat po! Ise-save ko na ang order ninyo.");
  await p.click(".inbox-reply button:has-text('Send')");
  await p.waitForSelector(".bubble.out:has-text('Ise-save ko na')");
  ok(true, "a typed reply is sent");

  // Make an order: Encode an order opens with what the buyer wrote.
  await p.click("a:has-text('Make an order')");
  await p.waitForURL(/\/orders\/new\?thread=/);
  ok((await p.inputValue("#chat")).includes("Mika Test 0917 555 3001"), "Encode an order starts with the buyer's chat");

  // When saving fails, Meta is told so and sends the message again: nothing is lost.
  const fn = "function public.inbox_record_message(text, text, text, text, text, text, jsonb, timestamptz, uuid, boolean)";
  const late = buyerMessage("m.e2e.late", "May kulay blue po ba?");
  sql(`revoke execute on ${fn} from service_role`);
  let refused;
  try { refused = await webhook(late); } finally { sql(`grant execute on ${fn} to service_role`); }
  ok(refused === 500, "a message that could not be saved is not answered with ok");
  ok((await webhook(late)) === 200, "the same message sent again is accepted");
  ok(sql("select count(*) from public.inbox_messages where external_id = 'm.e2e.late'") === "1", "and it is saved once, before the ok");

  // Done, then a new buyer message opens it again.
  await p.goBack();
  await p.waitForSelector(".inbox-head");
  await p.click("button:has-text('Mark done')");
  await p.waitForSelector("text=No open chats");
  ok(true, "a finished chat leaves the Open list");
  ok((await webhook(buyerMessage("m.e2e.2", "Pwede po ba ipadala bukas?"))) === 200, "a new message arrives");
  await sleep(1500);
  await p.goto(U + base + "/inbox");
  ok((await p.textContent(".inbox-list")).includes("Pwede po ba ipadala bukas?"), "a new message opens the chat again");
  if (S) await p.screenshot({ path: S + "inbox-thread.png", fullPage: true });

  ok(errors.length === 0, "no browser errors" + (errors.length ? ": " + errors.join(" | ") : ""));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
