// "Connect Facebook Page": sends an owner or admin to Facebook's own window to pick their Pages.
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { MANAGES, requireMembership } from "@/lib/auth";
import { loginDialogUrl, metaMissing } from "@/lib/meta/graph";
import { siteOrigin } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const bid = new URL(request.url).searchParams.get("business") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(bid)) redirect("/businesses");
  const { role, business } = await requireMembership(bid);
  if (!MANAGES.includes(role)) redirect(`/b/${business.id}/inbox?error=role`);
  if (metaMissing().length) redirect(`/b/${business.id}/inbox?error=setup`);

  const state = randomBytes(24).toString("base64url");
  (await cookies()).set("meta_connect", JSON.stringify({ state, business: business.id }), {
    httpOnly: true, secure: true, sameSite: "lax", path: "/api/meta", maxAge: 600,
  });
  redirect(loginDialogUrl(`${await siteOrigin()}/api/meta/callback`, state));
}
