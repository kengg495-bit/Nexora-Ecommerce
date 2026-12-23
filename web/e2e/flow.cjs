// End-to-end check of Phase 1: sign-up, onboarding, invites, roles, activity log, waitlist, delete.
// Run against a fresh backend (web/e2e/local-backend.sh) and the app on :3000:
//   node web/e2e/flow.cjs            (needs the "playwright" package and a Chromium)
// Set E2E_SHOTS=/some/dir to save screenshots.
const { chromium } = require("playwright");

const U = process.env.E2E_URL ?? "http://localhost:3000";
const S = process.env.E2E_SHOTS ? process.env.E2E_SHOTS.replace(/\/?$/, "/") : null;
const errors = [];
const shot = (p, name) => (S ? p.screenshot({ path: S + name, fullPage: true }) : null);
const ok = (c, m) => { if (!c) throw new Error("FAILED: " + m); console.log("✓", m); };

async function ctx(browser) {
  const c = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  await c.addCookies([{ name: "vnav", value: "all", url: U }]); // full sidebar; the Simple menu is checked in flow.cjs
  const p = await c.newPage();
  p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  p.on("pageerror", (e) => errors.push(String(e)));
  return p;
}
async function signup(p, name, email, url = U + "/signup") {
  await p.goto(url);
  await p.fill("#full_name", name); await p.fill("#email", email); await p.fill("#password", "demo12345");
  await p.check("input[name=agree]");
  await p.click("button[type=submit]:has-text('Create account')");
}

(async () => {
  const browser = await chromium.launch();
  const k = await ctx(browser);

  // Landing + protected redirect
  await k.goto(U); await shot(k, "01-landing.png");
  ok((await k.textContent("h1")).includes("leaks money"), "landing talks about the free audit");
  await k.click(".landing-hero a:has-text('Get my free audit')");
  await k.waitForURL(/\/signup\?goal=audit/);
  ok((await k.textContent(".card h1")).includes("Get your free Profit Leak Audit"), "sign-up keeps the audit goal");
  ok(await k.getAttribute("input[name=next]", "value") === "/onboarding?goal=audit", "sign-up sends to onboarding with the goal");
  await k.goto(U + "/b/00000000-0000-0000-0000-000000000000");
  ok(k.url().includes("/login?next="), "signed-out user is sent to login");
  await shot(k, "02-login.png");

  // Wrong password
  await k.fill("#email", "nobody@x.ph"); await k.fill("#password", "nope1234"); await k.click("button:has-text('Log in')");
  await k.waitForSelector(".notice.error"); ok((await k.textContent(".notice.error")).includes("Wrong email"), "wrong password shows a clear error");

  // Sign up owner
  await signup(k, "Kenneth Reyes", "kenneth@luna.ph");
  await k.waitForURL("**/onboarding"); ok(true, "sign-up lands on onboarding");
  ok((await k.textContent("h1")).includes("Kenneth"), "onboarding greets by first name");
  await k.click("button.tile:has-text('Ecommerce')");
  await k.fill("#name", "  Luna Beauty PH  "); await k.selectOption("#category", "Beauty and skincare");
  await k.check("input[value=shopee]"); await k.check("input[value=tiktok_shop]"); await k.selectOption("#orders", "300_1500");
  await shot(k, "03-onboarding.png");
  await k.click("button:has-text('Start my 14-day free trial')");
  await k.waitForURL(/\/b\/[0-9a-f-]{36}$/); const base = new URL(k.url()).pathname;
  ok((await k.textContent(".bizname")).includes("Luna Beauty PH"), "business created with trimmed name");
  ok((await k.textContent("main")).includes("14 days left"), "trial shows 14 days left");
  ok((await k.textContent("main")).includes("Shopee, TikTok Shop"), "channels saved");
  await shot(k, "04-home.png");

  // Simple menu, All tools and the Verity AI panel
  await k.context().addCookies([{ name: "vnav", value: "simple", url: U }]); await k.reload();
  const simpleNav = await k.textContent("nav.side");
  ok(simpleNav.includes("Orders") && simpleNav.includes("Profit Leak Audit") && !simpleNav.includes("Activity log") && !simpleNav.includes("Orders board"), "the Simple menu shows the main pages only");
  await k.click("button.alltools-btn"); await k.waitForSelector("[role=dialog][aria-label='All tools']");
  ok(await k.isVisible("[role=dialog] >> text=Activity log"), "All tools lists every page");
  await shot(k, "04b-all-tools.png");
  await k.click("[role=dialog] .mode-sw button:has-text('All tools')");
  await k.waitForFunction(() => document.querySelector("nav.side")?.textContent?.includes("Activity log"));
  ok(true, "switching to All tools puts every page in the sidebar");
  await k.keyboard.press("Escape");
  await k.click(".rail-fab"); await k.waitForSelector(".rail.open");
  ok((await k.textContent(".rail")).includes("helpers working for Luna Beauty PH"), "the Verity AI panel opens");
  await shot(k, "04c-ai-panel.png");

  // Team chat: the boss asks, the helper that owns the topic answers.
  await k.fill("#team-chat", "Anong ganap today?"); await k.press("#team-chat", "Enter");
  await k.waitForSelector(".chat-msg.helper >> text=Verity AI", { timeout: 30000 });
  ok((await k.textContent(".chat-list")).includes("Anong ganap today?"), "the team chat shows the question and a helper's answer");
  await k.fill("#team-chat", "@Encoder Hi po! Order ko po 2 Glow Serum\nLia Cruz 0917 123 4567\n12 Mabini St, Quezon City");
  await k.click(".chat-form button[type=submit]");
  await k.waitForSelector(".chat-msg.helper >> text=I read the order", { timeout: 30000 });
  ok((await k.textContent(".chat-list")).includes("Lia Cruz"), "Order Encoder reads the pasted chat and shows the order");
  await shot(k, "04d-team-chat.png");
  // Approve runs the job as this person, with the same checks as saving by hand: this shop has no
  // Glow Serum price yet, so the save is refused and the card waits again with the reason.
  await k.click(".job button:has-text('Approve: save the order')");
  await k.waitForSelector(".job >> text=Enter the price of Glow Serum", { timeout: 30000 });
  // The card re-renders after the refusal; wait for its button to be back instead of checking at once.
  await k.waitForSelector(".job button:has-text('Approve: save the order')", { timeout: 15000 });
  ok(true, "a job that cannot finish goes back to waiting, with the reason");
  await k.click(".chat-msg.helper a:has-text('Edit in Encode an order')"); await k.waitForURL(/\/orders\/new\?chat=/);
  ok((await k.inputValue("#chat")).includes("Lia Cruz 0917 123 4567") && !(await k.inputValue("#chat")).includes("@Encoder"), "Edit opens the pasted chat in Encode an order");
  await k.goto(U + base);
  if (!(await k.isVisible(".rail.open"))) await k.click(".rail-fab");
  await k.click(".job button:has-text('Dismiss')");
  await k.waitForSelector(".chat-msg.helper >> text=Dismissed by you");
  ok(true, "a job can be dismissed");
  if (await k.isVisible(".rail.open")) await k.click(".rail-hide");

  // Invite Maria
  await k.click("nav >> text=Team"); await k.waitForURL("**/team");
  await k.fill("#invite-email", "Maria@Luna.ph"); await k.selectOption("#invite-role", "staff");
  await k.click("button:has-text('Create invite link')");
  await k.waitForSelector("input[aria-label='Invite link']");
  const link = await k.inputValue("input[aria-label='Invite link']");
  ok(/\/invite\/[0-9a-f]{64}$/.test(link), "invite link created");
  ok((await k.textContent("main")).includes("Waiting to join"), "open invite listed");
  await k.fill("#invite-email", "maria@luna.ph"); await k.click("button:has-text('Create invite link')");
  await k.waitForSelector(".notice.error"); ok((await k.textContent(".notice.error")).includes("already has an open invite"), "duplicate invite blocked");
  await shot(k, "05-team-owner.png");

  // Wrong person opens link
  const x = await ctx(browser);
  await signup(x, "Stranger", "stranger@x.ph"); await x.waitForURL("**/onboarding");
  await x.goto(link); ok((await x.textContent("h1")).includes("Different email"), "invite refuses a different email");

  // Maria joins through the link
  const m = await ctx(browser);
  await m.goto(link); await m.waitForURL("**/login?next=**"); ok(true, "invite link asks to log in first");
  await m.click("a:has-text('Create an account')");
  await m.fill("#full_name", "Maria Santos"); await m.fill("#email", "maria@luna.ph"); await m.fill("#password", "demo12345");
  await m.check("input[name=agree]"); await m.click("button:has-text('Create account')");
  await m.waitForURL("**/invite/**"); ok((await m.textContent("h1")).includes("Join Luna Beauty PH"), "after sign-up Maria returns to the invite");
  await shot(m, "06-invite.png");
  await m.click("button:has-text('Accept and join')"); await m.waitForURL(/\/b\/[0-9a-f-]{36}$/);
  ok((await m.textContent(".bizname")).includes("Staff"), "Maria joined as Staff");
  ok(!(await m.isVisible("nav >> text=Activity log")), "staff has no activity log link");
  await m.goto(U + base + "/activity"); ok(new URL(m.url()).pathname === base, "staff is sent away from activity log");
  await m.goto(U + base + "/team");
  ok(!(await m.isVisible("#invite-email")), "staff cannot invite");
  ok((await m.textContent("main")).includes("kenneth@luna.ph"), "staff sees the team list");
  await shot(m, "07-team-staff.png");
  await m.goto(U + base + "/settings"); ok(!(await m.isVisible("#name")), "staff cannot edit settings");
  await m.goto(link); ok((await m.textContent("h1")).includes("Already used"), "used invite cannot be reused");

  // Owner: change role, owner rule
  await k.reload();
  const mariaRow = k.locator("tr", { hasText: "maria@luna.ph" });
  await mariaRow.locator("select").selectOption("viewer"); await mariaRow.locator("button:has-text('Save')").click();
  await k.waitForTimeout(800); await k.reload();
  ok((await k.locator("tr", { hasText: "maria@luna.ph" }).textContent()).includes("Viewer"), "owner changed Maria to Viewer");
  const meRow = k.locator("tr", { hasText: "(you)" });
  await meRow.locator("select").selectOption("staff"); await meRow.locator("button:has-text('Save')").click();
  await k.waitForSelector("p.bad[role=alert]");
  ok((await k.textContent("p.bad[role=alert]")).includes("at least one owner"), "the only owner cannot demote self");

  // Activity log
  await k.click("nav >> text=Activity log"); await k.waitForURL("**/activity");
  const act = await k.textContent("main");
  ok(act.includes("Invited maria@luna.ph as Staff") && act.includes("Maria Santos joined as Staff") && act.includes("role changed from Staff to Viewer"), "activity log tells the story");
  await shot(k, "08-activity.png");

  // Settings save
  await k.click("nav >> text=Settings"); await k.fill("#name", "Luna Beauty"); await k.click("button:has-text('Save')");
  await k.waitForSelector(".notice.ok"); await k.reload(); ok((await k.textContent(".bizname")).includes("Luna Beauty"), "settings saved");
  await shot(k, "09-settings.png");

  // Waitlist
  await x.goto(U + "/onboarding"); await x.click("button.tile:has-text('Clinic')");
  await x.fill("#business_name", "Dr. Cruz Dental"); await x.check("input[value='Bookings and schedules']");
  await x.click("button:has-text('Join the waitlist')"); await x.waitForSelector(".notice.ok");
  ok(true, "non-ecommerce user joins the waitlist");
  await shot(x, "10-waitlist.png");

  // Google button goes to Google through Supabase
  const g = await ctx(browser);
  await g.goto(U + "/login");
  const [req] = await Promise.all([
    g.waitForRequest((r) => r.url().includes("/auth/v1/authorize?provider=google"), { timeout: 15000 }),
    g.click("button:has-text('Continue with Google')"),
  ]);
  ok(req.url().includes("redirect_to=http%3A%2F%2Flocalhost%3A3000%2Fauth%2Fcallback") && req.url().includes("code_challenge="), "Google button starts Supabase Google sign-in (PKCE, correct return URL)");

  // Logout and log in again
  await k.click("button:has-text('Log out')"); await k.waitForURL("**/login");
  await k.goto(U + "/login?next=" + encodeURIComponent(base));
  await k.fill("#email", "kenneth@luna.ph"); await k.fill("#password", "demo12345"); await k.click("button:has-text('Log in')");
  await k.waitForURL("**" + base); ok(true, "log out, then log in again returns to the business");

  // Delete business
  await k.goto(U + base + "/settings");
  await k.fill("#confirm", "wrong"); await k.click("button:has-text('Delete business')");
  await k.waitForSelector(".notice.error"); ok(true, "delete needs the exact name");
  await k.fill("#confirm", "Luna Beauty"); await k.click("button:has-text('Delete business')");
  await k.waitForURL("**/onboarding"); ok(true, "business deleted; owner sent back to onboarding");

  // Mobile view
  const mob = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const mp = await mob.newPage(); await mp.goto(U); await shot(mp, "11-mobile-landing.png");

  const real = errors.filter((e) => !e.includes("accounts.google.com") && !e.includes("ERR_") && !e.includes("status of 400"));
  console.log("console errors:", JSON.stringify(real));
  await browser.close();
})().catch((e) => { console.error(e); console.log("console errors:", JSON.stringify(errors)); process.exit(1); });
