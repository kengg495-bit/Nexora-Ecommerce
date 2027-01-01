import { test } from "node:test";
import assert from "node:assert/strict";
import { buildNav, isCurrent, orderTabs, readNavMode, sidebarItems } from "../src/lib/nav.ts";

const base = "/b/x";
const keys = (items: { key: string }[]) => items.map((i) => i.key);

test("new accounts start with the Simple menu", () => {
  assert.equal(readNavMode(undefined), "simple");
  assert.equal(readNavMode("weird"), "simple");
  assert.equal(readNavMode("all"), "all");
});

test("the owner's Simple menu has the 10 main pages; All tools has every page", () => {
  const items = buildNav({ base, role: "owner", job: null, waiting: 2, unread: 3 });
  assert.deepEqual(keys(sidebarItems(items, "simple")), ["home", "import", "inbox", "bot", "orders", "products", "recovery", "costs", "ai", "settings"]);
  assert.equal(sidebarItems(items, "all").length, items.length);
  assert.ok(keys(items).includes("activity") && keys(items).includes("board"));
  assert.equal(items.find((i) => i.key === "ai")?.count, 2);
  assert.equal(items.find((i) => i.key === "inbox")?.count, 3, "unread buyer chats show on the Inbox");
});

test("buyer chats: staff see the Inbox; viewers, partners and creatives do not", () => {
  assert.ok(keys(buildNav({ base, role: "staff", job: "encoder" })).includes("inbox"));
  for (const role of ["viewer", "partner"] as const) assert.ok(!keys(buildNav({ base, role, job: null })).includes("inbox"), role);
  assert.ok(!keys(buildNav({ base, role: "staff", job: "creative" })).includes("inbox"));
});

test("staff never get money pages, and see Stock in the Simple menu", () => {
  const items = buildNav({ base, role: "staff", job: "encoder" });
  for (const k of ["ads", "audit", "data-health", "recovery", "profit-guard", "cash-flow", "activity", "ai-settings"]) assert.ok(!keys(items).includes(k), k);
  assert.ok(keys(sidebarItems(items, "simple")).includes("stock"));
  assert.equal(items.find((i) => i.key === "home")?.label, "Home");
});

test("creatives see no order pages and no order tabs", () => {
  const items = buildNav({ base, role: "staff", job: "creative" });
  assert.ok(!keys(items).some((k) => ["orders", "queue", "board", "encode", "stock", "restock"].includes(k)));
  assert.deepEqual(orderTabs(items), []);
});

test("viewers read orders but cannot encode", () => {
  const items = buildNav({ base, role: "viewer", job: null });
  assert.deepEqual(orderTabs(items).map((t) => t.label), ["All orders", "Board", "My queue"]);
});

test("Orders stays highlighted on every order page; Home only on itself", () => {
  const items = buildNav({ base, role: "owner", job: null });
  const orders = items.find((i) => i.key === "orders")!;
  const home = items.find((i) => i.key === "home")!;
  for (const p of ["/b/x/orders", "/b/x/orders/board", "/b/x/orders/new", "/b/x/queue"]) assert.ok(isCurrent(orders, p), p);
  assert.ok(!isCurrent(orders, "/b/x/ordersx"));
  assert.ok(isCurrent(home, "/b/x") && !isCurrent(home, "/b/x/orders"));
});
