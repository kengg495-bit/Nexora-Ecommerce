// End-to-end check of the free reader on "Encode an order": no AI, chat text read by rules and a
// GCash-like screenshot read on the device by Tesseract (the engine is served from /ocr). Run after encode.cjs.
const { chromium } = require("playwright");

const U = process.env.E2E_URL ?? "http://localhost:3000";
const S = process.env.E2E_SHOTS ? process.env.E2E_SHOTS.replace(/\/?$/, "/") : null;
const errors = [];
const ok = (c, m) => { if (!c) throw new Error("FAILED: " + m); console.log("✓", m); };

(async () => {
  const browser = await chromium.launch();

  // A receipt picture made on the spot: plain dark text on white, like a phone screenshot.
  const shot = await browser.newPage({ viewport: { width: 520, height: 300 } });
  await shot.setContent(`<body style="margin:0;padding:28px;background:#fff;font:26px/1.5 Arial;color:#111">
    <div>GCash</div><div>You have sent PHP 1,248.00</div><div>Ref No. 1234 567 890123</div></body>`);
  const receipt = await shot.screenshot({ type: "png" });
  await shot.close();

  const c = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await c.addCookies([{ name: "vnav", value: "all", url: U }]); // full sidebar; the Simple menu is checked in flow.cjs
  const p = await c.newPage();
  p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  p.on("pageerror", (e) => errors.push(String(e)));
  const outside = [];
  p.on("request", (r) => { if (!r.url().startsWith(U) && !r.url().startsWith("data:") && !r.url().startsWith("blob:")) outside.push(r.url()); });

  await p.goto(U + "/login");
  await p.fill("#email", "owner@sunskin.ph"); await p.fill("#password", "demo12345");
  await p.click("button:has-text('Log in')");
  await p.waitForURL(/\/b\/[0-9a-f-]{36}$/);
  await p.goto(p.url() + "/orders/new");

  // Text only.
  await p.fill("#chat", "Hi po! Order ko po 2 pcs Glow Serum, COD po\nAna Reyes 0918 555 1234\nBlk 4 Lot 9, Brgy. Molino III, Bacoor, Cavite\nPakitawag po bago ideliver");
  await p.click("button:has-text('Fill in (free reader)')");
  await p.waitForSelector("text=Filled in by the free reader");
  ok((await p.inputValue("#e-name")) === "Ana Reyes", "free reader: buyer name");
  ok((await p.inputValue("#e-phone")) === "09185551234", "free reader: phone");
  ok((await p.inputValue("#e-city")) === "Bacoor" && (await p.inputValue("#e-province")) === "Cavite", "free reader: city and province");
  ok((await p.inputValue("#e-payment")) === "cod", "free reader: COD");
  ok((await p.inputValue("[aria-label='Item 1']")).startsWith("Glow Serum") && (await p.inputValue("[aria-label='Quantity 1']")) === "2", "free reader: item and quantity");

  // Screenshot only: read on the device.
  await p.fill("#chat", "");
  await p.setInputFiles("input[type=file]", { name: "receipt.png", mimeType: "image/png", buffer: receipt });
  await p.waitForSelector("figure img");
  await p.click("button:has-text('Fill in (free reader)')");
  await p.waitForSelector("button:has-text('Fill in (free reader)'):not([disabled])", { timeout: 120000 });
  ok((await p.inputValue("#e-payment")) === "prepaid", "OCR: receipt -> paid already");
  ok((await p.textContent("main")).includes("1,248.00"), "OCR: receipt amount shown");
  if (S) await p.screenshot({ path: S + "free-reader.png", fullPage: true });
  ok(outside.length === 0, "nothing sent outside Verity" + (outside.length ? ": " + outside.join(" ") : ""));

  ok(errors.length === 0, "no browser errors" + (errors.length ? ": " + errors.join(" | ") : ""));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
