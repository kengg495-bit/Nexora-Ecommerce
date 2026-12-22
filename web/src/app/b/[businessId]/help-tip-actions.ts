"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { getUser } from "@/lib/auth";
import { closedTips, closeTip, TIP_COOKIE, TIP_META_KEY, TIP_PAGES, type TipPage } from "@/lib/helpTips";

/** Closes a help tip for good: saved in the user's account (all devices) and in a cookie (this browser, at once). */
export async function closeHelpTip(page: TipPage) {
  if (!(TIP_PAGES as readonly string[]).includes(page)) return;
  const { supabase, user } = await getUser();
  if (!user) return;
  const jar = await cookies();
  const list = closeTip(closedTips(user.user_metadata?.[TIP_META_KEY], jar.get(TIP_COOKIE)?.value), page);
  jar.set(TIP_COOKIE, list.join(","), { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", httpOnly: true });
  // The login token carries user_metadata, so other devices see it after their next token refresh.
  await supabase.auth.updateUser({ data: { [TIP_META_KEY]: list } });
  revalidatePath("/b", "layout");
}
