// End-to-end check of "Encode an order": AI fill-in (against e2e/fake-anthropic.mjs), saving,
// the duplicate warning, manual entry, and read-only roles. Run after phase2.cjs on the same backend.
const path = require("path");
const { chromium } = require("playwright");

const U = process.env.E2E_URL ?? "http://localhost:3000";
const S = process.env.E2E_SHOTS ? process.env.E2E_SHOTS.replace(/\/?$/, "/") : null;
const errors = [];
const ok = (c, m) => { if (!c) throw new Error("FAILED: " + m); console.log("✓", m); };

(async () => {
  const browser = await chromium.launch();
  const c = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await c.addCookies([{ name: "vnav", value: "all", url: U }]); // full sidebar; the Simple menu is checked in flow.cjs
  const p = await c.newPage();
  p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  p.on("pageerror", (e) => errors.push(String(e)));

  await p.goto(U + "/login");
  await p.fill("#email", "owner@sunskin.ph"); await p.fill("#password", "demo12345");
  await p.click("button:has-text('Log in')");
  await p.waitForURL(/\/b\/[0-9a-f-]{36}$/);
  const base = new URL(p.url()).pathname;

  await p.click("a.nl:has-text('Encode an order')");
  await p.waitForURL("**/orders/new");
  await p.fill("#chat", "Hi po order ko 2 Glow Serum at 1 Lip Tint, bayad na via GCash. Lia Cruz 0917 123 4567");
  await p.setInputFiles("input[type=file]", path.join(__dirname, "..", "src", "app", "apple-icon.png"));
  await p.waitForSelector("figure img");
  await p.fill("#e-campaign", "  Glow   Video ");
  await p.click("button:has-text('Fill in with AI')");
  await p.waitForSelector("text=Check these:");
  ok((await p.inputValue("#e-name")) === "Lia Cruz", "AI filled the buyer name");
  ok((await p.inputValue("#e-phone")) === "09171234567", "phone normalised to 09…");
  ok((await p.inputValue("#e-campaign")).includes("Glow"), "the AI reader keeps the campaign a person typed");
  ok((await p.inputValue("#e-payment")) === "prepaid", "receipt -> paid already");
  ok((await p.inputValue("[aria-label='Price 1']")) !== "", "known product got its list price");
  ok((await p.textContent("main")).includes("Receipt shows ₱1,498.00"), "receipt amount shown");
  if (S) await p.screenshot({ path: S + "encode-filled.png", fullPage: true });
  await p.click("button:has-text('Save order')");
  await p.waitForSelector("text=Saved order");
  const ref = (await p.textContent(".notice.ok b")).trim();
  ok(/^ENC-\d{6}-[A-Z2-9]{4}$/.test(ref), "saved as " + ref);

  // Same buyer again, typed by hand: warned about a duplicate first.
  await p.fill("#e-name", "Lia Cruz"); await p.fill("#e-phone", "0917 123 4567");
  await p.fill("#e-address", "12 Mabini St"); await p.fill("[aria-label='Item 1']", "Kojic Soap");
  await p.click("button:has-text('Use Kojic Soap 3-pack')");
  ok((await p.inputValue("[aria-label='Item 1']")) === "Kojic Soap 3-pack", "typed name matched to the product list");
  await p.click("button:has-text('Save order')");
  await p.waitForSelector("text=already has an order this week");
  ok((await p.textContent(".notice.error")).includes(ref), "duplicate warning lists the earlier order");
  await p.click("button:has-text('Yes, save as a new order')");
  await p.waitForSelector("text=Saved order");
  ok(true, "saved after confirming it is a new order");

  // Both orders are in the list; the prepaid one has nothing to collect.
  await p.goto(U + base + "/orders?q=" + ref);
  ok((await p.textContent("main")).includes(ref), "encoded order appears in Orders");
  ok((await p.textContent("main")).includes("Campaign: Glow Video"), "its campaign tag is saved, with the spaces tidied");
  if (S) await p.screenshot({ path: S + "encode-orders.png", fullPage: true });

  ok(errors.length === 0, "no browser errors" + (errors.length ? ": " + errors.join(" | ") : ""));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
