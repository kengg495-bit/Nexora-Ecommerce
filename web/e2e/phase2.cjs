// End-to-end check of Phase 2: uploads, remembered column matching, profit dashboard, staff limits.
// Run like flow.cjs, against a fresh backend and the app on :3000:  node web/e2e/phase2.cjs
const path = require("path");
const { chromium } = require("playwright");

const U = process.env.E2E_URL ?? "http://localhost:3000";
const S = process.env.E2E_SHOTS ? process.env.E2E_SHOTS.replace(/\/?$/, "/") : null;
const SAMPLES = path.join(__dirname, "..", "public", "samples");
const errors = [];
const shot = (p, name) => (S ? p.screenshot({ path: S + name, fullPage: true }) : null);
const ok = (c, m) => { if (!c) throw new Error("FAILED: " + m); console.log("✓", m); };
async function valueOf(p, label) {
  const sel = p.locator(`select[aria-label="${label}"]`);
  for (let i = 0; i < 50; i++) { const v = await sel.inputValue(); if (v) return v; await p.waitForTimeout(100); }
  return "";
}
const num = (s) => Number(String(s).replace(/[^\d]/g, ""));

async function ctx(browser) {
  const c = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await c.addCookies([{ name: "vnav", value: "all", url: U }]); // full sidebar; the Simple menu is checked in flow.cjs
  const p = await c.newPage();
  p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  p.on("pageerror", (e) => errors.push(String(e)));
  return p;
}
async function signup(p, name, email, next) {
  await p.goto(U + "/signup" + (next ? `?next=${encodeURIComponent(next)}` : ""));
  await p.fill("#full_name", name); await p.fill("#email", email); await p.fill("#password", "demo12345");
  await p.check("input[name=agree]");
  await p.click("button:has-text('Create account')");
}
async function upload(p, base, kindTitle, file, setup) {
  await p.goto(U + base + "/import");
  await p.click(`button.tile:has-text('${kindTitle}')`);
  if (setup) await setup(p);
  await p.setInputFiles("#file", path.join(SAMPLES, file));
  await p.waitForSelector("text=2. Match the columns");
}
async function importNow(p) {
  await p.click("button:has-text('Import')");
  await p.waitForSelector("text=Imported", { timeout: 30000 });
  const stats = {};
  for (const el of await p.locator(".card .grid > div").all()) {
    const label = await el.locator(".small.muted").textContent();
    stats[label.trim()] = num(await el.locator("div").nth(1).textContent());
  }
  return stats;
}

(async () => {
  const browser = await chromium.launch();
  const k = await ctx(browser);
  await signup(k, "Joy Santos", "owner@sunskin.ph");
  await k.waitForURL("**/onboarding");
  await k.click("button.tile:has-text('Ecommerce')");
  await k.fill("#name", "Sun Skin Shop");
  await k.click("button:has-text('Start my 14-day free trial')");
  await k.waitForURL(/\/b\/[0-9a-f-]{36}$/);
  const base = new URL(k.url()).pathname;
  ok((await k.textContent("main")).includes("Start with last month"), "empty shop asks for the first upload");

  // Sample shop: one click fills a made-up shop and opens the audit; one click removes it all again
  ok((await k.textContent("main")).includes("Getting started · 0 of 5 done"), "new shop shows the getting started checklist");
  ok((await k.textContent("main")).includes("Try a sample shop first"), "empty shop offers the sample shop");
  await k.click("button:has-text('Try with a sample shop')");
  await k.waitForURL("**/audit", { timeout: 60000 });
  const sampleAudit = await k.textContent("main");
  ok(sampleAudit.includes("Sample shop.") && sampleAudit.includes("Verity found") && sampleAudit.includes("Where the money leaks"), "sample shop shows its audit");
  await k.goto(U + base);
  ok((await k.textContent("main")).includes("Estimated profit"), "sample shop fills the dashboard");
  await shot(k, "p2-00-sample-shop.png");
  await k.click("button:has-text('Remove sample data')");
  await k.waitForSelector("text=Start with last month", { timeout: 30000 });
  ok(!(await k.isVisible("text=Sample shop.")), "sample data removed, the shop is empty again");
  ok((await k.textContent("main")).includes("Getting started · 0 of 5 done"), "sample data never ticks a checklist step");

  // Export guide next to the file picker, and the wrong-file hint
  await k.goto(U + base + "/import");
  ok((await k.textContent("details.guide")).includes("Shopee Seller Centre"), "orders shows the Shopee export guide");
  await upload(k, base, "Orders", "sample-products-costs.csv");
  ok(await k.isVisible("text=This looks like a products file, not orders."), "products file under orders is flagged");
  await k.click("button:has-text('Upload it as products')");
  await k.waitForSelector("text=2. Match the columns");
  ok(!(await k.isVisible("text=This looks like a products file")), "switching to products keeps the file and clears the hint");
  ok(await k.getAttribute("button.tile:has-text('Products and costs')", "aria-pressed") === "true", "products tile is chosen");

  // Products with costs
  let st = await importNow(k);
  ok(st["Added"] === 5 && st["Skipped"] === 0, "5 products with costs imported");

  // Orders: columns guessed, statuses understood
  await upload(k, base, "Orders", "sample-orders.csv", async (p) => {
    await p.selectOption("#source", "facebook");
  });
  ok(await valueOf(k, "Order number") === "Order No.", "order number column guessed");
  ok(await valueOf(k, "Price per piece") === "Unit Price", "price column guessed");
  ok(await valueOf(k, "Shipping you paid the courier") === "Shipping Cost", "shipping cost column guessed");
  ok(await valueOf(k, "Status for Returned") === "returned_to_seller", "'Returned' understood as RTS");
  await shot(k, "p2-01-mapping.png");
  st = await importNow(k);
  ok(st["New orders"] === 63 && st["Order lines"] === 87 && st["New products"] === 0 && st["Skipped"] === 0, "63 orders, 87 lines, matched to existing products");
  await shot(k, "p2-02-imported.png");

  // Products file again after the orders: the products exist now, so the costs update
  await upload(k, base, "Products and costs", "sample-products-costs.csv");
  st = await importNow(k);
  ok(st["Updated"] === 5 && st["Skipped"] === 0, "costs update for existing products after orders");

  // Same file again: remembered mapping, no duplicates
  await upload(k, base, "Orders", "sample-orders.csv", async (p) => { await p.selectOption("#source", "facebook"); });
  ok(await k.waitForSelector("text=We remembered how you matched this file", { timeout: 5000 }).then(() => true, () => false), "column matching remembered");
  st = await importNow(k);
  ok(st["New orders"] === 0 && st["Orders updated"] === 63, "re-upload updates, does not double");

  // Courier remittance report
  await upload(k, base, "Courier or payout report", "sample-courier-remittance.csv", async (p) => {
    await p.fill("#report", "J&T and Flash remittance");
  });
  ok(await valueOf(k, "Order or tracking number") === "Waybill No.", "waybill column guessed");
  st = await importNow(k);
  ok(st["Orders matched"] === 48 && st["Skipped"] === 0, "48 courier rows matched by tracking number");

  // Ad spend
  await upload(k, base, "Ad spend", "sample-meta-ad-spend.csv");
  st = await importNow(k);
  ok(st["Added"] === 45, "45 days of ad spend imported");

  // Getting started: orders, costs and the payout report are ticked from the uploads; the team is next
  await k.goto(U + base);
  const checklist = await k.textContent("section.checklist");
  ok(checklist.includes("3 of 5 done") && checklist.includes("Answer your shipping details once") && checklist.includes("Invite your team"), "checklist ticks orders, costs and payout report");
  await k.click("section.checklist button:has-text('Hide')");
  await k.waitForSelector("section.checklist", { state: "detached" });
  await k.reload();
  ok(!(await k.isVisible("section.checklist")), "the owner can hide the checklist");

  // Dashboard
  await k.goto(U + base + "?range=90d");
  const main = await k.textContent("main");
  ok(main.includes("Where the money went") && main.includes("Profit by week"), "dashboard shows breakdown and weekly chart");
  ok(!main.includes("no cost yet"), "no products missing cost");
  const verified = num(await k.locator(".metric:has-text('Verified profit') .value").textContent());
  ok(verified !== 0, "verified profit shown");
  ok(await k.locator("svg[role=img] path").count() >= 4, "weekly bars drawn");

  // Help tip: shown on Home, closes, and stays closed after a reload
  ok(await k.isVisible("aside.help-tip"), "home shows the help tip");
  await k.click("aside.help-tip button:has-text('Got it')");
  await k.waitForSelector("aside.help-tip", { state: "detached" }); // gone from the page once the save finished
  await k.reload();
  ok(!(await k.isVisible("aside.help-tip")), "closed help tip stays closed");
  await k.goto(U + base + "/orders");
  ok(await k.isVisible("aside.help-tip"), "other pages still show their own tip");
  await k.goto(U + base + "?range=90d");
  await k.hover("svg[role=img] rect[tabindex='0'] >> nth=1");
  ok(await k.waitForSelector("[role=status]:has-text('Week of')", { timeout: 3000 }).then(() => true, () => false), "hover shows the week's numbers");
  await shot(k, "p2-03-dashboard.png");

  await k.goto(U + base + "/orders?status=rts");
  ok((await k.textContent("main")).includes("Returned to seller (RTS)"), "orders can be filtered to returns");
  await shot(k, "p2-04-orders.png");
  await k.goto(U + base + "/products");
  await shot(k, "p2-05-products.png");

  // Money recovery: the owner sees what couriers still owe (the database checks test the cases themselves).
  await k.click("nav >> text=Money recovery"); await k.waitForURL("**/recovery");
  const rec = await k.textContent("main");
  ok(rec.includes("You can still claim") && rec.includes("Won back") && !rec.includes("not switched on"), "money recovery page works");
  await shot(k, "p2-06-recovery.png");

  // Verity saved you (Home): empty until a claim is won, then it counts the amount received
  await k.goto(U + base);
  let home = await k.textContent("main");
  ok(home.includes("Verity saved you") && home.includes("Nothing yet in this period"), "saved box starts empty");
  await k.goto(U + base + "/recovery");
  await k.locator("button:has-text('I filed it')").first().click();
  await k.waitForLoadState("networkidle"); // let the save finish before leaving the page
  // A filed claim moves to the Filed tab (reload until the save has landed)
  for (let i = 0; i < 20; i++) {
    await k.waitForTimeout(500);
    await k.goto(U + base + "/recovery?show=filed");
    if (await k.locator("button:has-text('Money received')").count()) break;
  }
  await k.locator("button:has-text('Money received')").first().click();
  await k.waitForLoadState("networkidle"); // let the save finish before leaving the page
  for (let i = 0; i < 20; i++) {
    await k.waitForTimeout(500);
    await k.goto(U + base + "/recovery?show=done");
    if (/Done · 1/.test(await k.textContent("main"))) break;
  }
  await k.goto(U + base);
  home = await k.textContent("main");
  ok(home.includes("Claims won from couriers and platforms") && home.includes("got back or not lost"), "a won claim shows in Verity saved you");
  await shot(k, "p2-06b-saved-you.png");

  // Profit Guard: every product with a break-even and a suggested price; the margin choice changes the column
  await k.click("nav >> text=Profit Guard"); await k.waitForURL("**/profit-guard");
  let guard = await k.textContent("main");
  ok(guard.includes("Break-even") && guard.includes("Price for 30%") && guard.includes("Glow Serum") && !guard.includes("Add a cost"), "profit guard prices every product");
  await k.click("nav[aria-label='Target margin'] >> text=40%"); await k.waitForURL("**margin=40**");
  guard = await k.textContent("main");
  ok(guard.includes("Price for 40%"), "target margin can be changed");
  await shot(k, "p2-06c-profit-guard.png");

  // Platform fees (Settings): defaults shown with their sources, owner can change them
  await k.goto(U + base + "/settings");
  ok((await k.inputValue("#shopee_fee")) === "12.74" && (await k.inputValue("#tiktok_fee")) === "8.94", "platform fee defaults shown");
  await k.fill("#tiktok_fee", "2.24"); await k.fill("#tiktok_order_fee", "0");
  await k.click("button:has-text('Save platform fees')");
  await k.waitForSelector("text=Shopee and TikTok Shop orders without a fee now use these rates");
  ok(true, "owner changes platform fees");

  // Cash flow: next 30 days by week; cash on hand changes the last column
  await k.click("nav >> text=Cash flow"); await k.waitForURL("**/cash-flow");
  let cash = await k.textContent("main");
  ok(cash.includes("By week") && cash.includes("Coming in") && cash.includes("Running total"), "cash flow by week");
  await k.fill("#cash", "1000"); await k.click("button:has-text('Update')"); await k.waitForURL("**cash=1000**");
  cash = await k.textContent("main");
  ok(cash.includes("Cash at the end"), "cash on hand used");
  await shot(k, "p2-06d-cash-flow.png");

  // Profit Leak Audit: one page with the total found, the plain facts and the leaks, biggest first
  await k.click("nav >> text=Profit Leak Audit"); await k.waitForURL("**/audit");
  const audit = await k.textContent("main");
  ok(audit.includes("Profit Leak Audit") && audit.includes("Delivered sales") && audit.includes("Fees took")
    && (audit.includes("Verity found") || audit.includes("No leaks found")), "profit leak audit shows its numbers");
  await k.goto(U + base + "/audit?range=90d");
  ok((await k.textContent("main")).includes("Last 90 days"), "audit period can be changed");
  await shot(k, "p2-06e-audit.png");

  // Data health: the sample files have costs and campaigns, but no stock counts. Then mistakes are planted and fixed.
  const health = async () => {
    await k.goto(U + base + "/data-health");
    const out = {};
    for (const el of await k.locator("[data-check]").all()) out[await el.getAttribute("data-check")] = { state: await el.getAttribute("data-state"), text: await el.textContent() };
    return out;
  };
  const daysBack = (n) => new Date(Date.now() - n * 86400000).toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
  await k.click("nav >> text=Data health"); await k.waitForURL("**/data-health");
  let h = await health();
  ok(h.no_cost.state === "ok" && h.ads_no_campaign.state === "ok", "data health: nothing wrong with costs and campaigns in clean files");
  ok(h.not_counted.state === "fix" && h.not_counted.text.includes("5 products were never counted"), "data health finds products never counted");
  ok(h.stale_orders.state !== "unknown", "data health can read the orders");
  await k.goto(U + base + "/orders?status=stale");
  const staleListed = num(await k.locator("text=/^[\\d,]+ orders$/").first().textContent());
  const staleShown = h.stale_orders.state === "fix" ? num(h.stale_orders.text.match(/^[\d,]+/)[0]) : 0;
  ok(staleListed === staleShown, "data health counts the same open orders as the Orders list (" + staleShown + ")");

  await k.goto(U + base + "/products");
  await k.fill("#p-name", "Test No Cost Cream"); await k.fill("#p-price", "100"); await k.click("form:has(#p-name) button");
  await k.waitForSelector("text=Added.");
  for (const [campaign, date] of [["", daysBack(3)], ["Named campaign", daysBack(3)], ["", daysBack(60)]]) {
    await k.goto(U + base + "/costs");
    await k.fill("#a-date", date); await k.fill("#a-camp", campaign); await k.fill("#a-amt", "500"); await k.click("button:has-text('Add ad spend')");
    await k.waitForSelector("text=Ad spend added.");
  }
  h = await health();
  ok(h.no_cost.state === "fix" && h.no_cost.text.includes("1 product has no cost") && h.no_cost.text.includes("Test No Cost Cream"), "data health finds the product with no cost");
  ok(h.ads_no_campaign.state === "fix" && h.ads_no_campaign.text.includes("1 ad spend line has no campaign name") && h.ads_no_campaign.text.includes("₱500"), "data health finds the recent ad spend with no campaign, and only that line");
  ok(Object.keys(h)[0] === "no_cost", "the missing cost comes first");
  await shot(k, "p2-06f-data-health.png");
  await k.click("[data-check=ads_no_campaign] a"); await k.waitForURL("**/costs?ads=no-campaign");
  ok(await k.locator("button:has-text('Delete')").count() >= 1 && !(await k.textContent("main")).includes("Named campaign"), "the link lists only the ad spend to fix");
  const adCard = k.locator(".card", { hasText: "Ad spend" }).first();
  await adCard.locator("button:has-text('Delete')").first().click();
  await k.waitForSelector("text=All of it has a campaign name.");
  await k.goto(U + base + "/products");
  const creamRow = k.locator("tr", { hasText: "Test No Cost Cream" });
  await creamRow.locator("[aria-label='Cost per piece']").fill("40"); await creamRow.locator("button:has-text('Save')").click();
  await creamRow.locator(".good").waitFor();
  h = await health();
  ok(h.no_cost.state === "ok" && h.ads_no_campaign.state === "ok", "fixed mistakes leave the data health page");

  // Ctrl K search: pages, orders (number, buyer, tracking) and products; Enter opens the first result
  await k.keyboard.press("Control+k");
  await k.waitForSelector("[role=dialog][aria-label=Search]");
  await k.fill("[role=dialog] input", "NX-1001");
  await k.waitForSelector("[role=option] >> text=Order NX-1001");
  await k.fill("[role=dialog] input", "glow");
  await k.waitForSelector("[role=option] >> text=Glow Serum 30ml");
  await k.fill("[role=dialog] input", "profit guard");
  await k.waitForSelector("[role=option] >> text=Profit Guard");
  await k.keyboard.press("Enter"); await k.waitForURL("**/profit-guard");
  ok(!(await k.isVisible("[role=dialog][aria-label=Search]")), "search opens a page and closes");
  await k.click("button.searchbtn"); await k.fill("[role=dialog] input", "JT7700037037");
  await k.waitForSelector("[role=option] >> text=Order NX-1001");
  await k.keyboard.press("Escape");
  ok(true, "search finds orders, products and pages");

  // Daily Brief: each money person can turn their own email off; the job refuses callers without the secret
  await k.goto(U + base + "/settings");
  ok(await k.isChecked("#daily_brief"), "daily brief on by default");
  await k.uncheck("#daily_brief");
  await k.click("form:has(#daily_brief) button[type=submit]");
  await k.waitForSelector("text=The Daily Brief is off for you.");
  await k.reload(); ok(!(await k.isChecked("#daily_brief")), "daily brief turned off");
  const cron = await k.request.get(U + "/api/cron/daily-brief");
  ok(cron.status() === 401, "daily brief job needs the secret");

  // Staff: invite, join, no money anywhere
  await k.goto(U + base + "/team");
  await k.fill("#invite-email", "staff@sunskin.ph"); await k.click("button:has-text('Create invite link')");
  await k.waitForSelector("input[aria-label='Invite link']");
  const link = await k.inputValue("input[aria-label='Invite link']");
  const m = await ctx(browser);
  await signup(m, "Rico Cruz", "staff@sunskin.ph", new URL(link).pathname);
  await m.waitForURL("**/invite/**");
  await m.click("button:has-text('Accept and join')");
  await m.waitForURL(/\/b\/[0-9a-f-]{36}$/);
  const staffHome = await m.textContent("main");
  ok(staffHome.includes("To ship") && !staffHome.includes("Estimated profit") && !staffHome.includes("₱"), "staff home has no money");
  ok(!(await m.isVisible("nav >> text=Ads and expenses")), "staff nav has no ad spend");
  ok(!(await m.isVisible("nav >> text=Money recovery")), "staff nav has no money recovery");
  await m.goto(U + base + "/recovery");
  ok(!(await m.textContent("main")).includes("You can still claim"), "staff cannot open money recovery");
  ok(!(await m.isVisible("nav >> text=Profit Guard")), "staff nav has no profit guard");
  await m.goto(U + base + "/profit-guard");
  ok(!(await m.textContent("main")).includes("Break-even"), "staff cannot open profit guard");
  await m.goto(U + base + "/settings");
  ok(!(await m.textContent("main")).includes("Platform fees"), "staff do not see platform fees");
  ok(!(await m.textContent("main")).includes("Daily Brief email"), "staff do not get the daily brief setting");
  ok(!(await m.isVisible("nav >> text=Cash flow")), "staff nav has no cash flow");
  await m.goto(U + base + "/cash-flow");
  ok(!(await m.textContent("main")).includes("By week"), "staff cannot open cash flow");
  ok(!(await m.isVisible("nav >> text=Profit Leak Audit")), "staff nav has no audit");
  await m.goto(U + base + "/audit");
  ok(!(await m.textContent("main")).includes("Fees took"), "staff cannot open the audit");
  ok(!(await m.isVisible("nav >> text=Data health")), "staff nav has no data health");
  await m.goto(U + base + "/data-health");
  ok((await m.locator("[data-check]").count()) === 0, "staff cannot open data health");
  await m.goto(U + base + "/products");
  const staffProducts = await m.textContent("main");
  ok(!staffProducts.includes("Cost") && !staffProducts.includes("Margin"), "staff see no costs or margins");
  await m.goto(U + base + "/orders");
  ok(!(await m.textContent("main")).includes("Profit"), "staff orders have no profit column");
  await shot(m, "p2-06-staff-orders.png");

  // Estimate rules change the numbers
  await k.goto(U + base + "/settings");
  await k.fill("#delivery_rate", "50"); await k.click("button:has-text('Save rules')");
  await k.waitForSelector("text=Every estimate now uses these numbers");
  ok(true, "estimate rules saved");

  // View as: the owner uses the shop as finance and as staff from the same account, then goes back
  const viewAs = async (value, label) => {
    await k.selectOption(".viewas select", value);
    await k.waitForSelector("text=Viewing as " + label);
  };
  await viewAs("staff:encoder", "Staff");
  ok(!(await k.textContent("main")).includes("Estimated profit"), "viewing as staff hides profit");
  ok(!(await k.isVisible("nav >> text=Cash flow")), "viewing as staff hides the money pages");
  await k.goto(U + base + "/cash-flow");
  ok(!(await k.textContent("main")).includes("By week"), "viewing as staff cannot open cash flow");
  await k.goto(U + base + "/team");
  ok(!(await k.isVisible("#invite-email")), "viewing as staff cannot invite");
  await viewAs("finance", "Finance");
  await k.goto(U + base + "/cash-flow");
  ok((await k.textContent("main")).includes("By week"), "viewing as finance opens cash flow");
  await k.click("button:has-text('Back to Owner')");
  await k.waitForSelector("text=Viewing as", { state: "detached" });
  await k.goto(U + base + "/team");
  ok(await k.isVisible("#invite-email"), "back to owner, with the team controls");
  ok(!(await m.isVisible(".viewas")), "staff have no View as");

  const real = errors.filter((e) => !e.includes("status of 400"));
  console.log("console errors:", JSON.stringify(real));
  if (real.length) process.exit(1);
  await browser.close();
})().catch((e) => { console.error(e); console.log("console errors:", JSON.stringify(errors)); process.exit(1); });
