"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import type { FormState } from "@/components/FormMessage";
import { CAN_WRITE, requireMembership } from "@/lib/auth";
import { checkPhoto, photoCutoff, photoPath, PHOTO_BUCKET, PHOTO_STATUSES } from "@/lib/orders/packingPhoto";

/** Saves the packing photo of one order (replacing an older one), then deletes this shop's photos past their keep time. */
export async function savePackingPhotoAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const businessId = String(formData.get("business_id"));
  const orderId = String(formData.get("order_id"));
  const { supabase, role } = await requireMembership(businessId);
  if (!CAN_WRITE.includes(role)) return { error: "Your role can view orders but not change them." };

  const photo = formData.get("photo");
  const file = photo instanceof File ? photo : null;
  const bad = checkPhoto(file);
  if (bad || !file) return { error: bad ?? "Take or pick a photo first." };

  const { data: order } = await supabase.from("orders").select("id, status, packing_photo_path")
    .eq("id", orderId).eq("business_id", businessId).maybeSingle();
  if (!order) return { error: "Order not found." };
  if (!PHOTO_STATUSES.includes(order.status)) return { error: "This order is no longer being packed or shipped." };

  const path = photoPath(businessId, orderId, crypto.randomUUID(), file.type);
  const storage = supabase.storage.from(PHOTO_BUCKET);
  const { error: upErr } = await storage.upload(path, file, { contentType: file.type, upsert: false });
  if (upErr) return { error: "Could not save the photo. Try again." };

  const { error } = await supabase.from("orders")
    .update({ packing_photo_path: path, packing_photo_at: new Date().toISOString() })
    .eq("id", orderId).eq("business_id", businessId);
  if (error) {
    await storage.remove([path]);
    return { error: "Could not save the photo. Try again." };
  }

  const old = order.packing_photo_path as string | null;
  after(async () => {
    if (old) await storage.remove([old]);
    await deleteOldPhotos(supabase, businessId);
  });
  revalidatePath(`/b/${businessId}/orders/board`);
  return { message: "Photo saved." };
}

type Client = Awaited<ReturnType<typeof requireMembership>>["supabase"];

/** Deletes up to 100 of this shop's photos older than the keep time. Runs after a new photo is saved, so no scheduler is needed. */
async function deleteOldPhotos(supabase: Client, businessId: string) {
  const { data } = await supabase.from("orders").select("id, packing_photo_path")
    .eq("business_id", businessId).not("packing_photo_path", "is", null)
    .lt("packing_photo_at", photoCutoff(new Date())).limit(100);
  if (!data?.length) return;
  const { error } = await supabase.storage.from(PHOTO_BUCKET).remove(data.map((r) => r.packing_photo_path as string));
  if (error) return;
  await supabase.from("orders").update({ packing_photo_path: null, packing_photo_at: null })
    .eq("business_id", businessId).in("id", data.map((r) => r.id));
}
