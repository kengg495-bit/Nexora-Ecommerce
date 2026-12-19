// Packing proof photo: one photo per order, taken while packing, kept KEEP_DAYS days.
// Pure, so it can be tested. The bucket rules are in supabase/migrations/20261222000001_packing_photos.sql.

export const PHOTO_BUCKET = "packing-proof";
/** The bucket refuses bigger files; the browser shrinks photos to about 100-200 KB first. */
export const PHOTO_MAX_BYTES = 1024 * 1024;
/** Long side of the shrunk photo, in pixels: enough to read a label and see the items. */
export const PHOTO_MAX_SIDE = 1280;
/** Photos older than this are deleted to stay inside the free storage. Courier and marketplace disputes are usually filed within a month. */
export const KEEP_DAYS = 60;
/** Orders that can get a photo: being packed, or already handed to the courier. */
export const PHOTO_STATUSES = ["confirmed", "shipped"];

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/webp": "webp" };

/** An error to show, or null when the file can be saved. */
export function checkPhoto(file: { type: string; size: number } | null): string | null {
  if (!file || file.size === 0) return "Take or pick a photo first.";
  if (!TYPES[file.type]) return "That file is not a photo we can save. Try again.";
  if (file.size > PHOTO_MAX_BYTES) return "The photo is too big. Try again.";
  return null;
}

/** Where the photo is stored: <business>/<order>/<random>.jpg|webp (the database checks the same shape). */
export function photoPath(businessId: string, orderId: string, randomId: string, type: string): string {
  return `${businessId}/${orderId}/${randomId}.${TYPES[type] ?? "jpg"}`;
}

/** Photos taken before this moment are old enough to delete. */
export function photoCutoff(now: Date): string {
  return new Date(now.getTime() - KEEP_DAYS * 86_400_000).toISOString();
}

/** Width and height to shrink a picture to, keeping its shape; never makes it bigger. */
export function fitSize(width: number, height: number, maxSide = PHOTO_MAX_SIDE): { width: number; height: number } {
  const scale = Math.min(1, maxSide / Math.max(width, height, 1));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}
