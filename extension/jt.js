// On jtexpress.ph: a small panel that fills the booking form. It never presses "Next step" and never submits.

(async () => {
  const { order } = await chrome.runtime.sendMessage({ type: "get" });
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
      ?.querySelector("input:not([readonly])");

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
    // Emptied first: J&T fills it again when its auto-fill has really finished, even on a second try.
    nameBox.value = "";
    nameBox.dispatchEvent(new Event("input", { bubbles: true }));
    put(paste, p.text);
    await wait(200);
    parse.click();
    for (let i = 0; i < 40 && !(nameBox.value && places().every(Boolean)); i++) await wait(200);
    const answered = Boolean(nameBox.value);
    await wait(300);
    // Then our exact values, because the auto-fill can shorten the address.
    put(nameBox, p.name);
    put(byHint(form, "Please fill in the Phone Number"), p.phone);
    put(byHint(form, "Please enter the detailed address"), p.address);
    if (!answered || !places().every(Boolean)) return "place";
    const [province, city] = places().map(plain);
    const wantCity = plain(p.city ?? "").replace(/^cityof|city$/g, "");
    // J&T can pick a wrong town with a similar name (San Fernando, La Union became Santo Tomas).
    return (p.province && plain(p.province) !== province) || !city.includes(wantCity) ? "differs" : "ok";
  }

  function readSender() {
    const form = formWith("Please fill in the Name", 0);
    const v = (hint) => byHint(form, hint)?.value.trim() ?? "";
    const p = { name: v("Please fill in the Name"), phone: v("Please fill in the Phone Number"), address: v("Please enter the detailed address") };
    const places = ["Area", "City", "Province"].map(v);
    if (!p.name || !p.phone || !p.address || !places.every(Boolean)) return null;
    return { ...p, text: [p.name, `0${p.phone.replace(/^0/, "")}`, p.address, ...places].join(", ") };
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
  const fill = add(box, "button", "Fill the form", "pri");
  const remember = add(box, "button", "Remember my sender details");
  const notes = add(box, "div");
  notes.setAttribute("role", "status");
  const label = add(box, "label", "Tracking number, after J&T gives it");
  const tracking = add(label, "input");
  const send = add(box, "button", "Send to Verity");
  document.body.append(host);

  const say = (lines) => {
    notes.replaceChildren();
    for (const [text, warn] of lines) add(notes, "p", text, warn ? "warn" : "");
  };

  const senderKey = `sender:${order.businessId}`; // one sender for each business
  const lost = () => say([["Something went wrong. Reload Verity, then press Book in J&T again.", true]]);

  let filled = []; // steps 2 and 3 of the last fill, so their warnings stay after Remember

  fill.onclick = async () => {
    fill.disabled = true;
    try {
      const pack = formWith("Please enter the Item Name");
      if (!pack) return say([["Open Send Package, then Send a Package. Log in first if J&T asks.", true]]);
      say([["Filling…"]]);
      // One heading for each J&T step, because steps 2 and 3 are filled while the page still shows step 1.
      const sender = (await chrome.storage.local.get(senderKey))[senderKey];
      let me = "ok";
      if (sender && !byHint(formWith("Please fill in the Name", 0), "Please fill in the Name")?.value) me = await fillPerson(0, sender);
      const step1 = me !== "ok"
        ? [["Step 1, you: J&T did not take all your details. Check them, and pick your province, city and barangay.", true]]
        : readSender()
          ? [["✓ Step 1, you: filled. Check it."]]
          : [["Step 1, you: type your own name, phone, province, city, barangay and address on the page. Then press Remember my sender details, so it is filled next time.", true]];

      const buyer = await fillPerson(1, order);
      if (buyer === "missing") return say([["J&T changed its form. Type this order by hand and tell Verity.", true]]);
      const picked = ["Area", "City", "Province"].map((h) => byHint(formWith("Please fill in the Name", 1), h)?.value).filter(Boolean).join(", ");
      const good = buyer === "ok" && !order.noStreet && order.phone;
      const step2 = [[`${good ? "✓ " : ""}Step 2, buyer: ${order.name} ${good ? "is filled" : "needs fixing"}.${picked ? ` J&T picked ${picked}. Make sure this is the buyer's barangay.` : ""}`]];
      if (buyer === "place") step2.push(["Pick the buyer's province, city and barangay yourself.", true]);
      if (buyer === "differs") step2.push([`Wrong place? The order says ${[order.city, order.province].filter(Boolean).join(", ")}.`, true]);
      if (order.noStreet) step2.push(["This order has no street address. Type it yourself.", true]);
      if (!order.phone) step2.push(["This order has no valid mobile number. Type it yourself.", true]);

      const named = put(byHint(pack, "Please enter the Item Name"), order.itemName);
      const counted = put(byHint(pack, "Please enter the quantity"), String(order.quantity));
      put(byHint(pack, "Please enter the remarks"), order.ref);
      const step3 = [named && counted ? ["✓ Step 3, package: item and quantity are filled."] : ["Step 3, package: type the item and quantity yourself.", true],
        ["You add the pick-up time, category and goods value, then submit it yourself."],
        ["Change the weight: J&T starts it at 0.01 kg.", true]];
      if (order.cod && !put(boxLabelled(pack, "COD Amount"), order.cod)) {
        step3.push([`COD of ₱${order.cod} was NOT set. Your J&T account needs "Apply for COD" first. Without it, the rider will not collect.`, true]);
      }
      filled = [...step2, ...step3];
      say([...step1, ...filled, ["Press Next step on the page to see each one."]]);
    } catch {
      lost();
    } finally {
      fill.disabled = false;
    }
  };

  remember.onclick = async () => {
    const sender = readSender();
    if (!sender) return say([["Fill in all of Sender Information first, then press this again.", true]]);
    try {
      await chrome.storage.local.set({ [senderKey]: sender });
    } catch {
      return lost();
    }
    say([["Saved on this computer only, for this business. Next time step 1 is filled for you. Now press Next step on the page."], ...filled]);
  };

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
