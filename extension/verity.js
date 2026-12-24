// On Verity: "Book in J&T" hands the order to the extension; the tracking number comes back into the same card.

document.documentElement.dataset.verityCourier = "1"; // tells the page the extension is here

document.addEventListener("click", (e) => {
  const button = e.target instanceof Element && e.target.closest("[data-jt-booking]");
  if (!button || !e.isTrusted) return;
  chrome.runtime.sendMessage({ type: "book", order: JSON.parse(button.dataset.jtBooking) });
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
