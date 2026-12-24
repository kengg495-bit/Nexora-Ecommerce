// Carries one order from a Verity tab to the J&T tab it opened, and the tracking number back.
// Buyer details stay in session storage: memory only, gone when the J&T tab or Chrome closes.

const VERITY = ["https://verity-web-seven.vercel.app", "http://localhost:3000"];
const JT = "https://www.jtexpress.ph";
const key = (tabId) => `tab:${tabId}`;

async function handle(msg, sender) {
  const origin = new URL(sender.url).origin;
  const tabId = sender.tab.id;

  if (msg.type === "book" && VERITY.includes(origin)) {
    const tab = await chrome.tabs.create({ url: "about:blank", openerTabId: tabId });
    // Saved before the page loads, so the J&T page always finds it.
    await chrome.storage.session.set({ [key(tab.id)]: { order: msg.order, verityTab: tabId } });
    await chrome.tabs.update(tab.id, { url: `${JT}/placeOrder` });
    return { ok: true };
  }

  if (origin !== JT) return { ok: false };
  const saved = (await chrome.storage.session.get(key(tabId)))[key(tabId)];
  if (msg.type === "get") return { order: saved?.order ?? null, done: Boolean(saved?.done) };
  if (msg.type === "done" && saved) {
    await chrome.storage.session.set({ [key(tabId)]: { ...saved, done: true } });
    return { ok: true };
  }
  if (msg.type === "tracking" && saved) {
    try {
      const reply = await chrome.tabs.sendMessage(saved.verityTab, { type: "tracking", orderId: saved.order.orderId, tracking: msg.tracking });
      if (reply?.ok) await chrome.tabs.update(saved.verityTab, { active: true });
      return { ok: Boolean(reply?.ok) };
    } catch {
      return { ok: false }; // the Verity tab was closed
    }
  }
  return { ok: false };
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  handle(msg, sender).then(reply, () => reply({ ok: false }));
  return true; // the answer comes later
});

chrome.tabs.onRemoved.addListener((tabId) => chrome.storage.session.remove(key(tabId)));
