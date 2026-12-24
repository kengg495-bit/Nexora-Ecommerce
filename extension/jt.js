// On jtexpress.ph: fills the booking form by itself and stops at step 3 (package). It never submits: the last button is for a person.

(async () => {
  const { order, done } = await chrome.runtime.sendMessage({ type: "get" });
  if (!order) return;

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const all = (selector) => [...document.querySelectorAll(selector)];
  /** The page keeps its own copy of each box, so it must be told about the change. */
  const put = (el, value) => {
    if (!el || !value) return false;
    el.value = value;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  };
  const byHint = (root, hint) => root?.querySelector(`[placeholder="${hint}"]`);
  const formWith = (hint, n = 0) => all("form").filter((f) => byHint(f, hint))[n];
  const boxLabelled = (root, label) =>
    [...(root?.querySelectorAll(".el-form-item") ?? [])]
      .find((i) => i.querySelector(".el-form-item__label")?.textContent.trim().startsWith(label))
      ?.querySelector("input:not([readonly]):not([disabled])");

  /** "Metro Manila", "METRO-MANILA" and "NCR" are the same place. */
  const plain = (s) => s.toLowerCase().replace(/[^a-zñ]/g, "").replace(/^(ncr|nationalcapitalregion)$/, "metromanila");

  /** Person n (0 sender, 1 recipient). J&T's own "Paste & Auto-fill" picks the province, city and barangay. */
  async function fillPerson(n, p) {
    const form = formWith("Please fill in the Name", n);
    const parse = all(".parse-btn")[n];
    const paste = parse?.parentElement.querySelector("textarea");
    if (!form || !paste) return "missing";
    const places = () => ["Province", "City", "Area"].map((h) => byHint(form, h)?.value ?? "");
    const nameBox = byHint(form, "Please fill in the Name");
    // Emptied first: J&T fills at least one of them when its auto-fill has really finished, even on a second try.
    // Not only the name, because J&T does not recognise every shop name.
    const typed = [nameBox, byHint(form, "Please fill in the Phone Number"), byHint(form, "Please enter the detailed address")];
    for (const box of typed) {
      box.value = "";
      box.dispatchEvent(new Event("input", { bubbles: true }));
    }
    put(paste, p.text);
    await wait(200);
    parse.click();
    for (let i = 0; i < 40 && !(typed.some((b) => b.value) && places().every(Boolean)); i++) await wait(200);
    const answered = typed.some((b) => b.value);
    await wait(300);
    // Then our exact values, because the auto-fill can shorten the address.
    put(nameBox, p.name);
    put(byHint(form, "Please fill in the Phone Number"), p.phone);
    put(byHint(form, "Please enter the detailed address"), p.address);
    if (!answered || !places().every(Boolean)) return "place";
    if (!p.city) return "nocity"; // nothing to compare J&T's pick with
    const [province, city] = places().map(plain);
    const wantCity = plain(p.city ?? "").replace(/^cityof|city$/g, "");
    // J&T can pick a wrong town with a similar name (San Fernando, La Union became Santo Tomas).
    return (p.province && plain(p.province) !== province) || !city.includes(wantCity) ? "differs" : "ok";
  }

  /** Moves on from step 1 or 2 only. Step 3's own "Next step" books the parcel, so it is never pressed here. */
  async function leave(n) { // true when the page moved on
    const form = formWith("Please fill in the Name", n);
    if (!form?.offsetParent || byHint(form, "Please enter the Item Name")) return false;
    [...form.querySelectorAll("button")].find((b) => b.textContent.trim().startsWith("Next step"))?.click();
    for (let i = 0; i < 25 && form.offsetParent; i++) await wait(200);
    return !form.offsetParent;
  }

  async function pickCategory(pack, name) {
    const input = byHint(pack, "Please enter the Item Category");
    if (!input || !name) return false;
    const options = () => [...(input.closest(".el-form-item")?.querySelectorAll("li") ?? []), ...all(".el-select-dropdown li")];
    if (!options().length) input.click();
    await wait(200);
    options().find((o) => o.textContent.trim() === name)?.click();
    await wait(200);
    return input.value === name;
  }

  // The panel. Text is only ever set as text, never as HTML.
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:16px;bottom:16px;z-index:2147483647";
  const root = host.attachShadow({ mode: "closed" });
  const add = (parent, tag, text = "", cls = "") => {
    const el = document.createElement(tag);
    el.textContent = text;
    el.className = cls;
    parent.append(el);
    return el;
  };
  add(root, "style", `
    .box{width:300px;max-height:80vh;overflow:auto;box-sizing:border-box;padding:14px;border-radius:12px;background:#fff;color:#1b1f3b;
      font:14px/1.45 system-ui,sans-serif;box-shadow:0 6px 28px #0004;border:1px solid #dcdff0}
    b.t{display:block;color:#3f45d9;margin-bottom:4px} p{margin:4px 0} .warn{color:#a32200;font-weight:600}
    button{width:100%;margin-top:8px;padding:9px;border-radius:8px;border:1px solid #c6caea;background:#fff;color:inherit;font:inherit;cursor:pointer}
    button.pri{background:#3f45d9;border-color:#3f45d9;color:#fff} button:disabled{opacity:.6}
    label{display:block;margin-top:12px} input{width:100%;box-sizing:border-box;margin-top:4px;padding:8px;border:1px solid #c6caea;border-radius:8px;font:inherit}`);
  const box = add(root, "div", "", "box");
  add(box, "b", `Verity order ${order.ref}`.trim(), "t");
  add(box, "p", `${order.name} · ${order.items}`);
  if (order.cod) add(box, "p", `Collect from the buyer: ₱${order.cod}`);
  const notes = add(box, "div");
  notes.setAttribute("role", "status");
  const fill = add(box, "button", "Fill again");
  const label = add(box, "label", "Tracking number, after J&T gives it");
  const tracking = add(label, "input");
  const send = add(box, "button", "Send to Verity");
  document.body.append(host);

  const say = (lines) => {
    notes.replaceChildren();
    for (const [text, warn] of lines) add(notes, "p", text, warn ? "warn" : "");
  };

  let step1 = [], step2 = []; // kept, because step 3 can be filled again without touching steps 1 and 2
  let run = 0; // a newer run stops an older one that is still waiting

  async function fillAll() {
    const mine = ++run;
    fill.disabled = true;
    try {
      const ready = () => formWith("Please enter the Item Name") && all(".parse-btn").length > 1;
      if (!ready()) say([["Log in to J&T if it asks, then open Send Package, Send a Package. It fills by itself."]]);
      while (!ready()) {
        await wait(500);
        if (mine !== run) return;
      }
      say([["Filling it for you…"]]);
      await wait(1000); // the page loads its list of places
      // Steps already passed are left alone: a person may have corrected them.
      const onSender = Boolean(formWith("Please fill in the Name", 0)?.offsetParent);
      const onBuyer = Boolean(formWith("Please fill in the Name", 1)?.offsetParent);
      const from = !onSender ? "skip" : order.sender ? await fillPerson(0, order.sender) : "missing";
      const buyer = onSender || onBuyer ? await fillPerson(1, order) : "skip";
      if (buyer === "missing") return say([["J&T changed its form. Type this order by hand and tell Verity.", true]]);

      const places = (n) => ["Area", "City", "Province"].map((h) => byHint(formWith("Please fill in the Name", n), h)?.value).filter(Boolean).join(", ");
      if (from !== "skip") step1 = from === "ok"
        ? [[`✓ Step 1, you: ${places(0)}`]]
        : [["Step 1, you: check your details, and your province, city and barangay. Then press Next step.", true]];
      const good = buyer === "ok" && !order.noStreet && order.phone;
      if (buyer !== "skip") step2 = [[`${good ? "✓ " : ""}Step 2, buyer: ${order.name}${places(1) ? `, ${places(1)}` : ""}`, !good]];
      if (buyer === "nocity") step2.push(["This order has no city. Check the place J&T picked.", true]);
      if (buyer === "place") step2.push(["Pick the buyer's province, city and barangay yourself.", true]);
      if (buyer === "differs") step2.push([`Wrong place? The order says ${[order.city, order.province].filter(Boolean).join(", ")}.`, true]);
      if (buyer !== "skip" && order.noStreet) step2.push(["This order has no street address. Type it yourself.", true]);
      if (buyer !== "skip" && !order.phone) step2.push(["This order has no valid mobile number. Type it yourself.", true]);
      say([...step1, ...step2]);

      // Stops at the first step that needs a person, and goes on when that person presses Next step.
      const passed = from === "skip" || (from === "ok" && await leave(0));
      const moved = buyer === "skip" || (passed && good && await leave(1));
      if (!moved) say([...step1, ...step2, ["Check the step on the page, then press Next step. The package is filled after that."]]);
      fill.disabled = false;
      const pack = formWith("Please enter the Item Name");
      while (!pack.offsetParent) {
        await wait(300);
        if (mine !== run) return;
        if (!pack.isConnected) return fillAll(); // J&T rebuilt its form
      }
      await wait(800); // J&T puts its own weight in first
      const missed = [
        ["item name", put(byHint(pack, "Please enter the Item Name"), order.itemName)],
        ["quantity", put(byHint(pack, "Please enter the quantity"), String(order.quantity))],
        ["weight (J&T starts it at 0.01 kg)", put(byHint(pack, "Please enter the Weight"), order.weight)],
        ["goods value", put(byHint(pack, "Please enter the Goods Value"), order.goodsValue)],
        ["category", await pickCategory(pack, order.category)],
      ].filter(([, done]) => !done).map(([what]) => what);
      put(byHint(pack, "Please enter the remarks"), order.ref);
      const codMissed = order.cod && !put(boxLabelled(pack, "COD Amount"), order.cod);
      const step3 = [missed.length ? [`Step 3, package: type the ${missed.join(", ")} yourself.`, true] : [codMissed ? "Step 3, package: filled, except the COD." : "✓ Step 3, package: filled."]];
      if (codMissed) {
        step3.push([`COD of ₱${order.cod} was NOT set. Your J&T account needs "Apply for COD" first. Without it, the rider will not collect.`, true]);
      }
      try {
        await chrome.runtime.sendMessage({ type: "done" });
      } catch { /* the extension was updated meanwhile; the warnings below matter more */ }
      say([...step1, ...step2, ...step3, ["Left for you: check the barangays, choose pick-up or drop-off, tick the terms, then press Next step to book."]]);
    } catch {
      say([["Something went wrong. Reload Verity, then book this order again.", true]]);
    } finally {
      if (mine === run) fill.disabled = false;
    }
  }

  fill.onclick = fillAll;
  // After a reload the parcel may already be booked, so a second filling needs a person.
  if (done) say([["This order was filled once already. Press Fill again only if you have not booked it yet, or you will pay for two parcels.", true]]);
  else fillAll();

  send.onclick = async () => {
    const value = tracking.value.replace(/\s+/g, "");
    if (!/^[A-Za-z0-9-]{8,30}$/.test(value)) return say([["Copy the tracking number from J&T into the box first.", true]]);
    let ok = false;
    try {
      ({ ok } = await chrome.runtime.sendMessage({ type: "tracking", tracking: value }));
    } catch {
      return say([["The extension was updated. Type the tracking number in Verity by hand.", true]]);
    }
    say(ok
      ? [["Sent. In Verity, press Save tracking."]]
      : [["Could not find this order in your Verity tab. Open its Orders board there and try again.", true]]);
  };
})();
