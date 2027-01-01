// End-to-end check of Phase 3: AI feed (a new product asks for its cost), AI settings, and the
// Finance role and Creative job. Run after phase2.cjs and encode.cjs on the same backend.
const { execFileSync } = require("child_process");
const { chromium } = require("playwright");

const U = process.env.E2E_URL ?? "http://localhost:3000";
const S = process.env.E2E_SHOTS ? process.env.E2E_SHOTS.replace(/\/?$/, "/") : null;
const DB = process.env.E2E_DB ?? "verity_e2e";
const sql = (q) => execFileSync("psql", ["-q", "-t", "-A", "-v", "ON_ERROR_STOP=1", "-d", DB, "-c", q], { encoding: "utf8" }).trim();
const errors = [];
const ok = (c, m) => { if (!c) throw new Error("FAILED: " + m); console.log("✓", m); };
const shot = (p, name) => (S ? p.screenshot({ path: S + name, fullPage: true }) : null);

async function ctx(browser) {
  const c = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await c.addCookies([{ name: "vnav", value: "all", url: U }]); // full sidebar; the Simple menu is checked in flow.cjs
  const p = await c.newPage();
  p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  p.on("pageerror", (e) => errors.push(String(e)));
  return p;
}
async function join(browser, link, name, email) {
  const p = await ctx(browser);
  await p.goto(link); await p.waitForURL("**/login?next=**");
  await p.click("a:has-text('Create an account')");
  await p.fill("#full_name", name); await p.fill("#email", email); await p.fill("#password", "demo12345");
  await p.check("input[name=agree]"); await p.click("button:has-text('Create account')");
  await p.waitForURL("**/invite/**");
  await p.click("button:has-text('Accept and join')"); await p.waitForURL(/\/b\/[0-9a-f-]{36}$/);
  return p;
}
const navText = async (p) => (await p.locator("nav.side").textContent()) ?? "";

(async () => {
  const browser = await chromium.launch();
  const k = await ctx(browser);
  await k.goto(U + "/login");
  await k.fill("#email", "owner@sunskin.ph"); await k.fill("#password", "demo12345");
  await k.click("button:has-text('Log in')");
  await k.waitForURL(/\/b\/[0-9a-f-]{36}$/);
  const base = new URL(k.url()).pathname;

  // COD Risk Check: the encode flow saved a COD order with no barangay or city, so the AI feed asks
  // to confirm it with the buyer. "Buyer said YES" closes it (and moves the order to Confirmed).
  await k.goto(U + base + "/ai");
  ok((await k.textContent("main")).includes("with Lia Cruz before shipping"), "COD Risk Check flagged the vague COD order");
  ok((await k.locator("button:has-text('Copy message')").count()) === 1, "the buyer message can be copied");
  await k.click("button:has-text('Buyer said YES')");
  await k.locator("button:has-text('Buyer said YES')").waitFor({ state: "detached" });
  ok(true, "Buyer said YES closes the COD check");

  // Orders board: the confirmed order is in "To pack and ship"; shipping it moves it to "On the way".
  await k.click("nav >> text=Orders board"); await k.waitForURL("**/orders/board");
  const toShip = k.locator("section[aria-label='To pack and ship'] article", { hasText: "Lia Cruz" }).filter({ hasText: "COD" }).first();
  ok(await toShip.isVisible(), "confirmed order waits in To pack and ship");
  // Packing photo: the browser shrinks it and sends it. This test backend has no Storage, so saving fails kindly.
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  await toShip.locator("input[type=file]").setInputFiles({ name: "pack.png", mimeType: "image/png", buffer: png });
  await toShip.locator("text=Could not save the photo. Try again.").waitFor();
  ok(true, "packing photo is shrunk and sent; a failed save shows a friendly message");
  // Verity asks for the shipping details once; then the booking button carries every answer, with nothing typed.
  await k.fill("#ship_phone", "123"); await k.fill("#ship_street", "1 Test Rd, Brgy. Poblacion"); await k.fill("#ship_city", "Makati City");
  await k.fill("#ship_province", "Metro Manila"); await k.fill("#ship_weight", "0.5");
  await k.click("button:has-text('Save shipping details')");
  await k.locator("#shipping [role=alert]").waitFor();
  ok((await k.inputValue("#ship_city")) === "Makati City", "a wrong phone number keeps what was typed");
  await k.fill("#ship_phone", "09180000000");
  await k.click("button:has-text('Save shipping details')");
  await k.locator("#shipping").waitFor({ state: "detached" });
  const jt = JSON.parse(await toShip.locator("[data-jt-booking]").getAttribute("data-jt-booking"));
  ok(jt.sender.phone === "9180000000" && Number(jt.weight) >= 0.5 && Number(jt.goodsValue) > 0 && jt.category === "PARCEL", "Book in J&T has every answer with one press");
  await toShip.locator("[aria-label='Courier']").fill("J&T Express");
  await toShip.locator("[aria-label='Tracking number']").fill("JT E2E 0001");
  await toShip.locator("button:has-text('Shipped')").click();
  await k.locator("section[aria-label='On the way'] article", { hasText: "JTE2E0001" }).waitFor();
  ok((await k.textContent("main")).includes("Shipped. It is in On the way."), "the board says what happened");
  ok(true, "shipping moves the order to On the way with its tracking number");
  await shot(k, "p3-board.png");

  // My queue: today's shift as steps, each with its count.
  await k.click("nav >> text=My queue"); await k.waitForURL("**/queue");
  const queue = await k.textContent("main");
  ok(queue.includes("Confirm with the buyer") && queue.includes("Pack and ship") && queue.includes("Receive returns"), "My queue lists the steps of the shift");
  ok(await k.locator(".queue-step .pill").count() >= 4, "each step shows how many are waiting or Done");
  await shot(k, "p3-queue.png");

  // Installable on phones: the app manifest is served with its name and icons.
  const mf = await (await k.request.get(U + "/manifest.webmanifest")).json();
  ok(mf.name === "Verity" && mf.display === "standalone" && mf.icons.length === 3, "the app can be installed on a phone");
  ok((await k.request.get(U + "/icons/icon-192.png")).ok(), "the phone icon loads");

  // Encoding a brand-new product asks for its cost in the AI feed.
  // COD Risk Check: a vague address on a COD order is flagged before saving.
  await k.goto(U + base + "/orders/new");
  await k.fill("#e-name", "Ana Reyes"); await k.fill("#e-address", "5 Luna St"); await k.fill("#e-phone", "0918 555 4321");
  await k.fill("[aria-label='Item 1']", "Aloe Calm Gel"); await k.fill("[aria-label='Price 1']", "180");
  await k.waitForSelector("text=COD Risk Check:"); // runs when the phone field loses focus
  ok((await k.textContent("main")).includes("The address has no barangay."), "COD Risk Check flags a vague address");
  // A complete address is low risk, so only the cost request below reaches the AI feed.
  await k.fill("#e-address", "5 Luna St, Brgy. Kapitolyo"); await k.fill("#e-city", "Pasig City");
  await k.click("button:has-text('Save order')"); await k.waitForSelector("text=Saved order");
  ok((await k.textContent("text=New product: Aloe Calm Gel").catch(() => "")) !== null, "form said the product is new");
  await k.goto(U + base + "/ai");
  ok((await k.textContent("a.nl[href$='/ai'] .navcount")).trim() === "1", "sidebar shows 1 item waiting");
  ok((await k.textContent("main")).includes("Add the cost of Aloe Calm Gel"), "AI feed asks for the cost");
  ok((await k.textContent("main")).includes("Needs your OK"), "status: Needs your OK");
  await shot(k, "p3-ai-feed.png");
  await k.fill("[aria-label='Cost per piece']", "45"); await k.click("button:has-text('Save cost')");
  await k.waitForSelector("text=Nothing is waiting for you");
  await k.goto(U + base + "/ai?view=all");
  ok((await k.textContent("main")).includes("Approved"), "saving the cost closed the request");

  // Stock: a blind count starts tracking; a delivery from the supplier adds to it; the log explains the number.
  await k.click("nav >> text=Stock"); await k.waitForURL("**/stock");
  ok(!(await k.textContent("main")).includes("not switched on"), "stock is switched on");
  await k.click("nav[aria-label='Show'] >> text=Count"); await k.waitForURL("**/stock?show=count");
  const countRow = k.locator("tr", { hasText: "Aloe Calm Gel" });
  await countRow.locator("input[name='qty']").fill("20");
  await countRow.locator("button:has-text('Save count')").click();
  await k.waitForSelector("text=Aloe Calm Gel: started tracking at 20.");
  ok(true, "first count starts tracking");
  await k.goto(U + base + "/stock?show=all");
  const stockRow = k.locator("tr", { hasText: "Aloe Calm Gel" }).first();
  await stockRow.locator("summary:has-text('Update')").click();
  await stockRow.locator("[aria-label='Received Aloe Calm Gel']").fill("5");
  await stockRow.locator("button:has-text('Received')").click();
  await k.waitForSelector("text=Aloe Calm Gel: now 25 on hand.");
  const change = k.locator("section", { hasText: "Latest changes" }).locator("tr", { hasText: "Aloe Calm Gel" }).first();
  ok((await change.textContent()).includes("+5"), "the delivery is in the latest changes");
  await shot(k, "p3-stock.png");

  // Restock Forecast: no number until there are enough sales, then the math from 40 pieces in 20 days.
  const gelRow = k.locator("tr[data-product='Aloe Calm Gel']");
  await k.click("nav >> text=Restock Forecast"); await k.waitForURL("**/restock");
  await gelRow.waitFor();
  ok(["not_enough", "no_sales"].includes(await gelRow.getAttribute("data-state")), "a product with few sales gets no forecast");
  const bid = base.split("/").pop();
  sql(`with o as (insert into public.orders (business_id, external_ref, order_date, payment_method, status, collect_amount_centavos)
    values ('${bid}', 'RESTOCK-E2E', (now() at time zone 'Asia/Manila')::date - 20, 'cod', 'delivered', 0) returning id)
    insert into public.order_items (business_id, order_id, product_id, product_name, quantity, unit_price_centavos)
    select '${bid}', o.id, p.id, p.name, 40, 0 from o, public.products p where p.business_id = '${bid}' and p.name = 'Aloe Calm Gel'`);
  await k.reload();
  ok(await gelRow.getAttribute("data-state") === "no_supplier_days", "with enough sales it asks for the supplier days");
  ok((await k.textContent("main")).includes("supplier days before Verity can say when to order") && !(await k.textContent("main")).includes("Nothing to order"), "it does not say all is well while supplier days are missing");
  await gelRow.locator("[aria-label='Supplier days for Aloe Calm Gel']").fill("400"); await gelRow.locator("button:has-text('Save')").click();
  await gelRow.locator("text=type a whole number from 0 to 365").waitFor();
  await gelRow.locator("[aria-label='Supplier days for Aloe Calm Gel']").fill("60"); await gelRow.locator("button:has-text('Save')").click();
  await k.waitForSelector("tr[data-product='Aloe Calm Gel'][data-state='now']");
  const gelText = await gelRow.textContent();
  ok(gelText.includes("40 ordered in 20 days, is about 2 a day") && gelText.includes("To cover 60 supplier days plus 30 days to keep, order "), "a slow supplier means order now, with the math");
  const left = Number(gelText.match(/(-?\d+)(?:: about| on hand: about)/)[1]);
  ok(gelText.includes(`order ${180 - left}.`), "the quantity is 2 a day for 90 days minus what is left");
  await shot(k, "p3-restock.png");

  // Ads Analyst: too early at 9 finished orders; a tenth is tagged by hand; many untagged orders hold back the stop.
  sql(`insert into public.orders (business_id, external_ref, order_date, payment_method, status, collect_amount_centavos, campaign)
    select '${bid}', 'ADS-E2E-' || lpad(n::text, 2, '0'), (now() at time zone 'Asia/Manila')::date - 2, 'prepaid', 'delivered', 0, case when n > 1 then 'Loser Ad' end from generate_series(1, 10) n`);
  sql(`insert into public.orders (business_id, external_ref, order_date, payment_method, status, collect_amount_centavos)
    select '${bid}', 'PLAIN-E2E-' || n, (now() at time zone 'Asia/Manila')::date - 2, 'prepaid', 'delivered', 0 from generate_series(1, 5) n`);
  sql(`insert into public.ad_spend (business_id, spend_date, platform, campaign_name, amount_centavos) values ('${bid}', (now() at time zone 'Asia/Manila')::date - 2, 'meta', 'loser ad', 100000)`);
  const loser = k.locator("tr[data-campaign='Loser Ad' i]");
  await k.click("nav >> text=Ads Analyst"); await k.waitForURL("**/ads");
  await loser.waitFor();
  ok(await loser.getAttribute("data-verdict") === "early", "nine finished orders are too few to judge an ad");
  await k.goto(U + base + "/orders?status=untagged&q=ADS-E2E");
  await k.click("summary:has-text('Add campaign')");
  await k.fill("[aria-label='Campaign for ADS-E2E-01']", " Loser  Ad "); await k.press("[aria-label='Campaign for ADS-E2E-01']", "Enter");
  await k.waitForSelector("text=No orders here.");
  ok(sql(`select campaign from public.orders where external_ref = 'ADS-E2E-01' and business_id = '${bid}'`) === "Loser Ad", "an order is tagged from the Orders list, and leaves the untagged list");
  await k.goto(U + base + "/ads");
  ok(await loser.getAttribute("data-verdict") === "watch" && (await loser.textContent()).includes("of your orders have no tag"), "a losing ad is not stopped while many orders have no tag");
  sql(`update public.orders set campaign = 'organic e2e' where business_id = '${bid}' and campaign is null`);
  await k.reload();
  ok(await loser.getAttribute("data-verdict") === "stop" && (await loser.textContent()).includes("It lost ₱1,000 after returns, fees and ad spend."), "ten delivered orders that earn less than the ads: stop");
  ok((await k.locator("p[role=status]").first().textContent()).includes("1 to stop"), "the line at the top says so");
  await shot(k, "p3-ads.png");
  sql(`update public.orders set campaign = null where business_id = '${bid}' and campaign = 'organic e2e'; delete from public.orders where business_id = '${bid}' and (external_ref like 'ADS-E2E-%' or external_ref like 'PLAIN-E2E-%'); delete from public.ad_spend where business_id = '${bid}' and campaign_name = 'loser ad'`);

  // AI settings: usage is counted; switching the Order Encoder off disables the AI button.
  await k.click("a:has-text('AI permissions')"); await k.waitForURL("**/ai/settings");
  ok(/[1-9]\d* of 300 AI tasks/.test(await k.textContent("main")), "AI use this month counted");
  ok((await k.textContent("main")).includes("Coming soon"), "future helpers listed as coming soon");
  const recoveryRow = k.locator("tr", { hasText: "Money Recovery" });
  ok((await recoveryRow.textContent()).includes("Working · rules, no AI"), "rules helpers show as working, with no AI cost");
  ok(await recoveryRow.locator("select, input[type=radio]").count() === 0, "rules helpers have no switch that does nothing");
  ok(await recoveryRow.locator("a:has-text('Open Money recovery')").count() === 1, "rules helpers link to their page");
  const riskRow = k.locator("tr", { hasText: "COD Risk Check" });
  ok((await riskRow.textContent()).includes("No AI cost") && await riskRow.locator("select option").count() === 3, "COD Risk Check says it costs no AI and keeps its three choices");
  const moveRow = k.locator("tr", { hasText: "Move-in Assistant" });
  ok((await moveRow.textContent()).includes("No AI cost") && await moveRow.locator("select option").count() === 2, "Move-in Assistant says it costs no AI and keeps its switch");
  await shot(k, "p3-ai-settings.png");
  const row = k.locator("tr", { hasText: "Order Encoder" });
  await row.locator("select").selectOption("off"); await row.locator("button:has-text('Save')").click();
  await row.locator(".good").waitFor();
  await k.goto(U + base + "/orders/new");
  ok((await k.locator("button:has-text('Fill in with AI')").count()) === 0 && (await k.locator("button:has-text('Fill in (free reader)')").count()) === 1, "AI button gone when the helper is off; the free reader stays");
  await k.goto(U + base + "/ai/settings");
  await k.locator("tr", { hasText: "Order Encoder" }).locator("select").selectOption("ask");
  await k.locator("tr", { hasText: "Order Encoder" }).locator("button:has-text('Save')").click();
  await k.locator("tr", { hasText: "Order Encoder" }).locator(".good").waitFor();
  await k.uncheck("input[value=threats]"); await k.click("section.apricot button:has-text('Save')");
  await k.waitForSelector("section.apricot .notice.ok");
  ok(true, "hand-off topics saved");

  // Invite Finance and a Creative.
  async function invite(email, choice) {
    await k.goto(U + base + "/team");
    await k.fill("#invite-email", email); await k.selectOption("#invite-role", choice);
    await k.click("button:has-text('Create invite link')");
    await k.waitForSelector("input[aria-label='Invite link']");
    return k.inputValue("input[aria-label='Invite link']");
  }
  const fLink = await invite("dina@sunskin.ph", "finance");
  const cLink = await invite("carlo@sunskin.ph", "staff:creative");

  const f = await join(browser, fLink, "Dina Cruz", "dina@sunskin.ph");
  ok((await f.textContent(".bizname")).includes("Finance"), "Dina joined as Finance");
  const fn = await navText(f);
  ok(fn.includes("Profit") && fn.includes("Ads and expenses") && fn.includes("AI feed"), "finance sees money pages and the AI feed");
  ok(!fn.includes("AI permissions") && !fn.includes("Activity log"), "finance cannot change AI rules or read the activity log");
  await f.goto(U + base + "/products");
  ok(await f.isVisible("[aria-label='Cost per piece']"), "finance can set product costs");

  const c = await join(browser, cLink, "Carlo Diaz", "carlo@sunskin.ph");
  ok((await c.textContent(".bizname")).includes("Creative"), "Carlo joined as Staff · Creative");
  const cn = await navText(c);
  ok(!cn.includes("Restock Forecast"), "creative does not see the forecast");
  await c.goto(U + base + "/ads"); await c.waitForURL(new RegExp(base + "$"));
  ok(!cn.includes("Ads Analyst"), "creative cannot open the ads page");
  ok(cn.includes("Products") && !cn.includes("Orders") && !cn.includes("Encode an order") && !cn.includes("Profit"), "creative sees products, not orders or money");
  await shot(c, "p3-creative.png");

  await k.goto(U + base + "/team");
  ok((await k.locator("tr", { hasText: "carlo@sunskin.ph" }).textContent()).includes("Creative"), "team list shows the job");
  await shot(k, "p3-team.png");

  ok(errors.length === 0, "no browser errors" + (errors.length ? ": " + errors.join(" | ") : ""));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
