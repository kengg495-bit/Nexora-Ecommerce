// On Verity: "Book in J&T" hands the order to the extension; the tracking number comes back into the same card.

document.addEventListener("click", (e) => {
  const button = e.target instanceof Element && e.target.closest("[data-jt-booking]");
  if (!button || !e.isTrusted) return;
  // This runs before the page's own click handler. Marking the button tells the page not to use its copy-and-paste way.
  delete button.dataset.taken;
  if (!chrome.runtime?.id) return; // the extension was updated or removed after this page opened
  button.dataset.taken = "1";
  const failed = () => {
    delete button.dataset.taken;
    alert("The Verity extension could not open J&T. Reload this page and try again.");
  };
  chrome.runtime.sendMessage({ type: "book", order: JSON.parse(button.dataset.jtBooking) })
    .then((r) => { if (!r?.ok) failed(); }, failed);
}, true);

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg.type !== "tracking") return;
  const card = document.querySelector(`[data-order-id="${CSS.escape(msg.orderId)}"]`);
  const tracking = card?.querySelector('input[name="tracking"]');
  const courier = card?.querySelector('input[name="courier"]');
  if (!tracking || !courier) return reply({ ok: false });
  courier.value = "J&T Express";
  tracking.value = msg.tracking;
  card.scrollIntoView({ block: "center" });
  card.querySelector('button[value="book"]')?.focus();
  reply({ ok: true });
});
