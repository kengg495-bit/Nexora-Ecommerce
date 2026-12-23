// Facebook sends the seller back here after they pick their Pages. For each Page (and its Instagram
// account) Verity keeps an encrypted token and asks Meta to send its messages to the webhook.
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { MANAGES, requireMembership } from "@/lib/auth";
import { adminDb, exchangeCode, GraphError, listPages, subscribePage } from "@/lib/meta/graph";
import { encryptToken } from "@/lib/meta/tokens";
import { siteOrigin } from "@/lib/site";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const jar = await cookies();
  let saved: { state?: string; business?: string } = {};
  try {
    saved = JSON.parse(jar.get("meta_connect")?.value ?? "{}");
  } catch {
    saved = {};
  }
  jar.delete({ name: "meta_connect", path: "/api/meta" });
  const bid = saved.business ?? "";
  if (!/^[0-9a-f-]{36}$/.test(bid)) redirect("/businesses");
  const back = (q: string) => redirect(`/b/${bid}/inbox?${q}`);

  if (params.get("error") || !params.get("code")) back("error=cancelled");
  if (!saved.state || params.get("state") !== saved.state) back("error=expired");
  const { user, role } = await requireMembership(bid);
  if (!MANAGES.includes(role)) back("error=role");

  let connected = 0;
  let taken = 0;
  let failed = 0;
  try {
    const userToken = await exchangeCode(params.get("code")!, `${await siteOrigin()}/api/meta/callback`);
    const pages = await listPages(userToken);
    if (!pages.length) back("error=nopages");
    const db = adminDb();
    const key = process.env.TOKEN_ENCRYPTION_KEY ?? "";
    for (const p of pages) {
      const accounts = [{ platform: "facebook", external_id: p.id, name: p.name }];
      if (p.instagram_business_account?.id) {
        const ig = p.instagram_business_account;
        accounts.push({ platform: "instagram", external_id: ig.id, name: ig.username ? `@${ig.username}` : `${p.name} (Instagram)` });
      }
      try {
        await subscribePage(p.id, p.access_token);
      } catch {
        failed++;
        continue;
      }
      for (const a of accounts) {
        const { data: existing } = await db.from("channel_connections").select("id, business_id")
          .eq("platform", a.platform).eq("external_id", a.external_id).maybeSingle();
        if (existing && existing.business_id !== bid) {
          taken++;
          continue;
        }
        const row = { business_id: bid, platform: a.platform, external_id: a.external_id, page_id: p.id, name: a.name.slice(0, 200),
          status: "active", last_error: null, connected_by: user.id };
        const { data: conn, error } = existing
          ? await db.from("channel_connections").update(row).eq("id", existing.id).select("id").single()
          : await db.from("channel_connections").insert(row).select("id").single();
        if (error || !conn) {
          failed++;
          continue;
        }
        await db.from("channel_tokens").upsert({ connection_id: conn.id, token_cipher: encryptToken(p.access_token, key), updated_at: new Date().toISOString() });
        connected++;
      }
    }
  } catch (e) {
    // redirect() works by throwing; let it through.
    if (!(e instanceof GraphError) && !(e instanceof Error && e.message.includes("SUPABASE_SECRET_KEY"))) throw e;
    back("error=meta");
  }
  back(`connected=${connected}&taken=${taken}&failed=${failed}`);
}
