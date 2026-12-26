import { test } from "node:test";
import assert from "node:assert/strict";
import { draftFromChat } from "../src/lib/chatOrder.ts";
import { splitAddress } from "../src/lib/freeReader.ts";
import type { SellerOrder } from "../src/lib/ai/seller.ts";

const order: SellerOrder = { name: "Ana Reyes", phone: "09171234567", address: "12 Rosas St, Brgy Uno, Pasig City", payment: "COD", items: [{ product: "Slim Tea", qty: 2 }] };
const products = [{ id: "p1", name: "Slim Tea", price: 59900 }];

test("a chat order becomes the same draft a person would type", () => {
  const r = draftFromChat(order, products, { fee: "80", city: "Pasig", province: "Metro Manila" });
  assert.ok("draft" in r);
  assert.equal(r.total, 119800);
  assert.equal(r.draft.payment, "cod");
  assert.deepEqual([r.draft.address, r.draft.city, r.draft.province], ["12 Rosas St, Brgy Uno", "Pasig", "Metro Manila"]);
  assert.deepEqual(r.draft.items, [{ product_id: "p1", product: "Slim Tea", qty: "2", price: "599.00" }]);
});

test("GCash in a chat is not yet paid", () => {
  const r = draftFromChat({ ...order, payment: "GCash" }, products, { fee: "0", city: "Pasig", province: "Metro Manila" });
  assert.ok("draft" in r);
  assert.equal(r.draft.payment, "other");
  assert.match(r.draft.notes, /Will pay by GCash, not yet paid/);
});

test("an unfinished order or a missing product is refused", () => {
  assert.ok("error" in draftFromChat({ ...order, phone: "" }, products, { fee: "0", city: "Pasig", province: "Metro Manila" }));
  assert.ok("error" in draftFromChat(order, [], { fee: "0", city: "Pasig", province: "Metro Manila" }));
  assert.ok("error" in draftFromChat(order, [{ ...products[0], price: 0 }], { fee: "0", city: "Pasig", province: "Metro Manila" }));
});

test("finds the city with or without commas", () => {
  assert.deepEqual(splitAddress("12 Rosas St Brgy Uno Pasig City"), { address: "12 Rosas St Brgy Uno", city: "Pasig", province: "Metro Manila" });
  assert.deepEqual(splitAddress("Blk 5 Lot 2, Brgy Sto Nino, Quezon City"), { address: "Blk 5 Lot 2, Brgy Sto Nino", city: "Quezon City", province: "Metro Manila" });
  assert.deepEqual(splitAddress("Purok 3, Brgy Uno, Lipa, Batangas"), { address: "Purok 3, Brgy Uno", city: "Lipa", province: "Batangas" });
  assert.deepEqual(splitAddress("somewhere far"), { address: "somewhere far", city: "", province: "" });
});

test("reads the city from the end of the address", () => {
  const at = (a: string) => { const r = splitAddress(a); return [r.address, r.city, r.province]; };
  assert.deepEqual(at("12 Rosas St Pasig City, Metro Manila"), ["12 Rosas St", "Pasig", "Metro Manila"]);
  assert.deepEqual(at("Blk 5 Lot 2 Brgy Pinagsama Taguig, Metro Manila"), ["Blk 5 Lot 2 Brgy Pinagsama", "Taguig", "Metro Manila"]);
  assert.deepEqual(at("45 Mabini St, San Pedro, Angeles City, Pampanga"), ["45 Mabini St, San Pedro", "Angeles", "Pampanga"]);
  assert.deepEqual(at("123 Rizal St, San Juan, Taytay, Rizal"), ["123 Rizal St, San Juan", "Taytay", "Rizal"]);
  assert.deepEqual(at("Blk 1 Lot 2, Rizal, Makati City"), ["Blk 1 Lot 2, Rizal", "Makati", "Metro Manila"]);
  assert.deepEqual(at("8 Luna St, Quezon City 1100"), ["8 Luna St 1100", "Quezon City", "Metro Manila"]);
  assert.deepEqual(at("5 Luna St, Brgy San Juan"), ["5 Luna St, Brgy San Juan", "", ""]);
  assert.deepEqual(at("5 Luna St, Sta Maria, Bulacan"), ["5 Luna St, Sta Maria", "", "Bulacan"]);
});

test("correcting the city or province never loses words of the address", () => {
  const save = (address: string, city: string, province: string) => { const r = draftFromChat({ ...order, address }, products, { fee: "0", city, province }); assert.ok("draft" in r); return r.draft.address; };
  assert.equal(save("Blk 5 Lot 2, Villa San Pedro", "Bacoor", "Cavite"), "Blk 5 Lot 2, Villa San Pedro");
  assert.equal(save("45 J. Rizal", "Makati", "Metro Manila"), "45 J. Rizal");
  assert.equal(save("12 Rosas St, Pasig City", "pasig", "Metro Manila"), "12 Rosas St");
});

test("City of, QC and a zip code before the province", () => {
  const at = (a: string) => { const r = splitAddress(a); return [r.address, r.city, r.province]; };
  assert.deepEqual(at("12 Rosas St, City of Manila"), ["12 Rosas St", "Manila", "Metro Manila"]);
  assert.deepEqual(at("8 Luna St, City of San Fernando, Pampanga"), ["8 Luna St", "San Fernando", "Pampanga"]);
  assert.deepEqual(at("12 Rosas St, Pasig City 1600, Metro Manila"), ["12 Rosas St 1600", "Pasig", "Metro Manila"]);
  assert.deepEqual(at("12 Rosas St QC"), ["12 Rosas St", "Quezon City", "Metro Manila"]);
});

test("QC is the city only at the end of the address", () => {
  assert.equal(splitAddress("Unit 5 QC Tower, Makati City").address, "Unit 5 QC Tower");
  assert.deepEqual(splitAddress("12 Rosas St, QC 1100, Metro Manila"), { address: "12 Rosas St 1100", city: "Quezon City", province: "Metro Manila" });
});
