import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { canBookJt, jtBooking, jtReady, mobile10, readSender } from "../src/lib/jtBooking.ts";
import { planStep } from "../src/lib/orderFlow.ts";

const order = {
  id: "o1", payment_method: "cod", province: "Metro Manila", external_ref: "FB-1", customer_name: "Testing, Buyer", customer_phone: "+63 917 000 0000",
  address: "123 Sample St,\n Brgy. Commonwealth", city: "Quezon City", collect_amount_centavos: 125050,
  order_items: [{ product_name: "Mug", quantity: 2 }, { product_name: "Lid", quantity: 1 }],
};

test("phone numbers become the 10 digits after +63", () => {
  for (const p of ["09170000000", "+63 917 000 0000", "639170000000", "9170000000"]) assert.equal(mobile10(p), "9170000000");
  for (const p of [null, "", "02 8123 4567", "0917000000"]) assert.equal(mobile10(p), "");
});

test("an order becomes a J&T booking", () => {
  const b = jtBooking(order, "b1")!;
  assert.equal(b.text, "Testing Buyer, 09170000000, 123 Sample St, Brgy. Commonwealth, Quezon City, Metro Manila");
  assert.equal(b.cod, "1250.50");
  assert.equal(b.quantity, 3);
  assert.equal(jtBooking({ ...order, collect_amount_centavos: 0 }, "b1")!.cod, "");
  assert.equal(jtBooking({ ...order, collect_amount_centavos: 50000 }, "b1")!.cod, "500");
  assert.equal(jtBooking({ ...order, address: "1 A St, Quezon City" }, "b1")!.address, "1 A St, Quezon City");
});

test("only COD orders ask the rider to collect", () => {
  for (const payment_method of ["marketplace", "credit_terms", "prepaid", "cop", "other"]) {
    assert.equal(jtBooking({ ...order, payment_method }, "b1")!.cod, "");
  }
  assert.ok(!canBookJt({ payment_method: "marketplace", courier: null, tracking_number: null }));
});

test("the province is sent once, and a missing street is flagged", () => {
  assert.match(jtBooking({ ...order, city: "San Fernando", province: "La Union" }, "b1")!.text, /San Fernando, La Union$/);
  assert.doesNotMatch(jtBooking({ ...order, city: "Cebu City", province: "Cebu" }, "b1")!.text, /Cebu City, Cebu/);
  assert.equal(jtBooking({ ...order, address: null }, "b1")!.noStreet, true);
  assert.equal(jtBooking(order, "b1")!.noStreet, false);
});

test("no name or no address: nothing to book", () => {
  assert.equal(jtBooking({ ...order, customer_name: null }, "b1"), null);
  assert.equal(jtBooking({ ...order, address: " ", city: null }, "b1"), null);
});

test("only orders without tracking, and not for another courier", () => {
  assert.ok(canBookJt({ payment_method: "cod", courier: null, tracking_number: null }));
  assert.ok(canBookJt({ payment_method: "cod", courier: "J&T Express", tracking_number: null }));
  assert.ok(!canBookJt({ payment_method: "cod", courier: "LBC", tracking_number: null }));
  assert.ok(!canBookJt({ payment_method: "cod", courier: "J&T Express", tracking_number: "123" }));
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

const sender = { name: "Testing Shop", phone: "0918 000 0000", street: "1 Test Rd, Brgy. Poblacion", city: "Makati City", province: "Metro Manila" };
const parcel = { weight: "0.5", goodsValue: "599", category: "PARCEL" };

test("everything typed in Verity goes to J&T in one booking", () => {
  const r = jtReady(jtBooking(order, "b1")!, sender, parcel);
  assert.ok(typeof r !== "string");
  assert.equal(r.sender.text, "Testing Shop, 09180000000, 1 Test Rd, Brgy. Poblacion, Makati City, Metro Manila");
  assert.equal(r.sender.phone, "9180000000");
  assert.deepEqual([r.weight, r.goodsValue, r.category, r.orderId], ["0.5", "599", "PARCEL", "o1"]);
});

test("a booking with something missing does not go out", () => {
  const b = jtBooking(order, "b1")!;
  for (const s of [{ ...sender, city: " " }, { ...sender, phone: "0992667797" }]) assert.equal(typeof jtReady(b, s, parcel), "string");
  for (const p of [{ ...parcel, weight: "" }, { ...parcel, weight: "0" }, { ...parcel, weight: "abc" }, { ...parcel, goodsValue: "" }, { ...parcel, category: "X" }]) {
    assert.equal(typeof jtReady(b, sender, p), "string");
  }
});

test("the value of the goods is the COD amount, else the prices on the order", () => {
  const priced = { ...order, payment_method: "prepaid", order_items: [{ product_name: "Mug", quantity: 2, unit_price_centavos: 15050 }] };
  assert.equal(jtBooking(order, "b1")!.worth, "1250.50");
  assert.equal(jtBooking(priced, "b1")!.worth, "301");
  assert.equal(jtBooking({ ...priced, order_items: order.order_items }, "b1")!.worth, "");
});

test("a broken saved sender is ignored", () => {
  assert.deepEqual(readSender(JSON.stringify(sender)), sender);
  for (const bad of [null, "", "{", "null", '{"name":5}']) assert.equal(readSender(bad).name, "");
});
