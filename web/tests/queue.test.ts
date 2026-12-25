// Unit tests for My queue. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildQueue, leftToDo, type QueueOrder } from "../src/lib/orders/queue.ts";

const order = (id: string, status: string, date: string, photo: string | null = null): QueueOrder => ({
  id, external_ref: `R-${id}`, customer_name: "Ana", order_date: date, status, packing_photo_path: photo,
});
const base = { comingBack: 0, feedWaiting: 0, today: "2026-12-20", shipDays: 2, waitingForYes: new Set<string>() };

test("an empty shift has every step done", () => {
  const steps = buildQueue({ ...base, open: [] });
  assert.deepEqual(steps.map((s) => s.key), ["confirm", "pack", "returns", "feed"]);
  assert.equal(leftToDo(steps), 0);
});

test("orders split into confirm and pack, oldest first, late and risky marked", () => {
  const steps = buildQueue({
    ...base,
    waitingForYes: new Set(["2"]),
    open: [
      order("1", "pending", "2026-12-20"),
      order("2", "pending", "2026-12-16"),
      order("3", "confirmed", "2026-12-19", "b/o/p.jpg"),
      order("4", "confirmed", "2026-12-15"),
    ],
  });
  const [confirm, pack] = steps;
  assert.equal(confirm.count, 2);
  assert.equal(confirm.lines[0].id, "2");
  assert.equal(confirm.lines[0].late, true);
  assert.match(confirm.lines[0].label, /4d · late/);
  assert.equal(confirm.lines[0].note, "Risky COD: wait for the buyer's YES");
  assert.match(confirm.lines[1].label, /today/);
  assert.equal(pack.count, 2);
  assert.equal(pack.lines[0].id, "4");
  assert.equal(pack.lines[0].note, "No packing photo yet");
  assert.equal(pack.lines[1].note, undefined);
  assert.equal(pack.help, "1 late · 1 still need a packing photo");
});

test("only 5 lines are shown, but the count is complete", () => {
  const open = Array.from({ length: 8 }, (_, n) => order(String(n), "pending", `2026-12-1${n}`));
  const [confirm] = buildQueue({ ...base, open });
  assert.equal(confirm.count, 8);
  assert.equal(confirm.lines.length, 5);
});

test("stock shows only once counted, and counts as one task", () => {
  const steps = buildQueue({ ...base, open: [], comingBack: 2, feedWaiting: 1, stock: { out: 1, low: 3 } });
  const stock = steps.find((s) => s.key === "stock")!;
  assert.equal(stock.count, 4);
  assert.match(stock.help, /1 out of stock, 3 running low/);
  assert.equal(leftToDo(steps), 2 + 1 + 1);
});
