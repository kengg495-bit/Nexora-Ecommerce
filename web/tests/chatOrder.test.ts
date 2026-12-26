import { test } from "node:test";
import assert from "node:assert/strict";
import { draftFromChat } from "../src/lib/chatOrder.ts";
import { splitAddress } from "../src/lib/freeReader.ts";
import type { SellerOrder } from "../src/lib/ai/seller.ts";

const order: SellerOrder = { name: "Ana Reyes", phone: "09171234567", address: "12 Rosas St, Brgy Uno, Pasig City", payment: "COD", items: [{ product: "Slim Tea", qty: 2 }] };
const products = [{ id: "p1", name: "Slim Tea", price: 59900 }];

test("a chat order becomes the same draft a person would type", () => {
  const r = draftFromChat(order, products, "80");
  assert.ok("draft" in r);
  assert.equal(r.total, 119800);
  assert.equal(r.draft.payment, "cod");
  assert.deepEqual([r.draft.address, r.draft.city, r.draft.province], ["12 Rosas St, Brgy Uno", "Pasig", "Metro Manila"]);
  assert.deepEqual(r.draft.items, [{ product_id: "p1", product: "Slim Tea", qty: "2", price: "599.00" }]);
});

test("GCash in a chat is not yet paid", () => {
  const r = draftFromChat({ ...order, payment: "GCash" }, products, "0");
  assert.ok("draft" in r);
  assert.equal(r.draft.payment, "other");
  assert.match(r.draft.notes, /Will pay by GCash, not yet paid/);
});

test("an unfinished order or a missing product is refused", () => {
  assert.ok("error" in draftFromChat({ ...order, phone: "" }, products, "0"));
  assert.ok("error" in draftFromChat(order, [], "0"));
  assert.ok("error" in draftFromChat(order, [{ ...products[0], price: 0 }], "0"));
});

test("finds the city with or without commas", () => {
  assert.deepEqual(splitAddress("12 Rosas St Brgy Uno Pasig City"), { address: "12 Rosas St Brgy Uno", city: "Pasig", province: "Metro Manila" });
  assert.deepEqual(splitAddress("Blk 5 Lot 2, Brgy Sto Nino, Quezon City"), { address: "Blk 5 Lot 2, Brgy Sto Nino", city: "Quezon City", province: "Metro Manila" });
  assert.deepEqual(splitAddress("Purok 3, Brgy Uno, Lipa, Batangas"), { address: "Purok 3, Brgy Uno", city: "Lipa", province: "Batangas" });
  assert.deepEqual(splitAddress("somewhere far"), { address: "somewhere far", city: "", province: "" });
});
