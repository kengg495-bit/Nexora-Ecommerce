import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { canBookJt, jtBooking, mobile10 } from "../src/lib/jtBooking.ts";
import { planStep } from "../src/lib/orderFlow.ts";

const order = {
  id: "o1", external_ref: "FB-1", customer_name: "Testing, Buyer", customer_phone: "+63 917 000 0000",
  address: "123 Sample St,\n Brgy. Commonwealth", city: "Quezon City", collect_amount_centavos: 125050,
  order_items: [{ product_name: "Mug", quantity: 2 }, { product_name: "Lid", quantity: 1 }],
};

test("phone numbers become the 10 digits after +63", () => {
  for (const p of ["09170000000", "+63 917 000 0000", "639170000000", "9170000000"]) assert.equal(mobile10(p), "9170000000");
  for (const p of [null, "", "02 8123 4567", "0917000000"]) assert.equal(mobile10(p), "");
});

test("an order becomes a J&T booking", () => {
  const b = jtBooking(order)!;
  assert.equal(b.text, "Testing Buyer, 09170000000, 123 Sample St, Brgy. Commonwealth, Quezon City");
  assert.equal(b.cod, "1250.50");
  assert.equal(b.quantity, 3);
  assert.equal(jtBooking({ ...order, collect_amount_centavos: 0 })!.cod, "");
  assert.equal(jtBooking({ ...order, collect_amount_centavos: 50000 })!.cod, "500");
  assert.equal(jtBooking({ ...order, address: "1 A St, Quezon City" })!.address, "1 A St, Quezon City");
});

test("no name or no address: nothing to book", () => {
  assert.equal(jtBooking({ ...order, customer_name: null }), null);
  assert.equal(jtBooking({ ...order, address: " ", city: null }), null);
});

test("only orders without tracking, and not for another courier", () => {
  assert.ok(canBookJt({ courier: null, tracking_number: null }));
  assert.ok(canBookJt({ courier: "J&T Express", tracking_number: null }));
  assert.ok(!canBookJt({ courier: "LBC", tracking_number: null }));
  assert.ok(!canBookJt({ courier: "J&T Express", tracking_number: "123" }));
});

test("saving the tracking number does not ship the order", () => {
  const plan = planStep("book", { courier: "J&T Express", tracking: " 1234 5678 " }, "now");
  assert.deepEqual(plan, { from: ["confirmed"], patch: { courier: "J&T Express", tracking_number: "12345678" } });
  assert.equal(typeof planStep("book", { courier: "J&T Express", tracking: "" }, "now"), "string");
});

test("the extension only runs on Verity and J&T, and only asks for storage", () => {
  const m = JSON.parse(readFileSync(new URL("../../extension/manifest.json", import.meta.url), "utf8"));
  assert.deepEqual(m.permissions, ["storage"]);
  assert.equal(m.host_permissions, undefined);
  assert.deepEqual(m.content_scripts.flatMap((c: { matches: string[] }) => c.matches),
    ["https://verity-web-seven.vercel.app/*", "http://localhost:3000/*", "https://www.jtexpress.ph/*"]);
});
