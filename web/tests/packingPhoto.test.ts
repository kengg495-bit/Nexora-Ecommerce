// Unit tests for the packing proof photo helpers. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkPhoto, fitSize, photoCutoff, photoPath, PHOTO_MAX_BYTES } from "../src/lib/orders/packingPhoto.ts";

test("only small JPEG or WebP photos are saved", () => {
  assert.equal(checkPhoto({ type: "image/jpeg", size: 150_000 }), null);
  assert.equal(checkPhoto({ type: "image/webp", size: 90_000 }), null);
  assert.match(checkPhoto(null)!, /photo first/);
  assert.match(checkPhoto({ type: "image/jpeg", size: 0 })!, /photo first/);
  assert.match(checkPhoto({ type: "image/png", size: 1000 })!, /not a photo/);
  assert.match(checkPhoto({ type: "application/pdf", size: 1000 })!, /not a photo/);
  assert.match(checkPhoto({ type: "image/jpeg", size: PHOTO_MAX_BYTES + 1 })!, /too big/);
});

test("the photo goes in the order's own folder", () => {
  assert.equal(photoPath("b-1", "o-2", "r-3", "image/jpeg"), "b-1/o-2/r-3.jpg");
  assert.equal(photoPath("b-1", "o-2", "r-3", "image/webp"), "b-1/o-2/r-3.webp");
});

test("photos older than 60 days are old", () => {
  assert.equal(photoCutoff(new Date("2026-12-20T00:00:00.000Z")), "2026-10-21T00:00:00.000Z");
});

test("big photos shrink to 1280 on the long side; small ones stay", () => {
  assert.deepEqual(fitSize(4000, 3000), { width: 1280, height: 960 });
  assert.deepEqual(fitSize(3000, 4000), { width: 960, height: 1280 });
  assert.deepEqual(fitSize(800, 600), { width: 800, height: 600 });
  assert.deepEqual(fitSize(0, 0), { width: 1, height: 1 });
});
