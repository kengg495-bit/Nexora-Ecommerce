// The Daily Brief job. Vercel Cron calls it every day at 00:00 UTC (8 AM Manila; on the free plan it can run
// any time in that hour) with "Authorization: Bearer <CRON_SECRET>". It needs three server-only settings in
// Vercel: CRON_SECRET, SUPABASE_SECRET_KEY and RESEND_API_KEY. Without them it sends nothing.
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL } from "@/lib/env";
import { buildBrief, manilaDays, type BriefData } from "@/lib/dailyBrief";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Recipient = { business_id: string; business_name: string; user_id: string; email: string };

const FROM = process.env.BRIEF_FROM || "Verity <onboarding@resend.dev>"; // Resend's test sender until a domain is set up

async function send(to: string, subject: string, html: string, text: string) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: FROM, to: [to], subject, html, text }),
  });
  if (res.ok) return null;
  const body = await res.text().catch(() => "");
  return `${res.status} ${body.slice(0, 200)}`;
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "not allowed" }, { status: 401 });
  }
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key || !process.env.RESEND_API_KEY || !SUPABASE_URL) {
    return Response.json({ skipped: "The Daily Brief is not switched on: SUPABASE_SECRET_KEY or RESEND_API_KEY is missing." });
  }
  const site = (process.env.NEXT_PUBLIC_SITE_URL || "https://verity-web-seven.vercel.app").replace(/\/$/, "");
  const db = createClient(SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { today, yesterday } = manilaDays();

  const { data, error } = await db.rpc("daily_brief_recipients", { p_day: today });
  if (error) return Response.json({ error: "could not list recipients" }, { status: 500 });
  const people = (data ?? []) as Recipient[];

  const briefs = new Map<string, BriefData | null>(); // one read per business: every recipient may see the money
  let sent = 0;
  let failed = 0;
  for (const p of people) {
    if (!briefs.has(p.business_id)) {
      const r = await db.rpc("daily_brief_data", { p_business_id: p.business_id, p_user_id: p.user_id, p_day: yesterday });
      briefs.set(p.business_id, r.error ? null : (r.data as BriefData));
    }
    const d = briefs.get(p.business_id);
    let problem: string | null = "could not read the numbers";
    if (d) {
      const b = buildBrief(d, p.business_name, site, p.business_id);
      problem = await send(p.email, b.subject, b.html, b.text);
    }
    if (problem) failed++;
    else sent++;
    const logged = await db.from("daily_brief_log").upsert(
      { business_id: p.business_id, user_id: p.user_id, brief_day: today, status: problem ? "failed" : "sent", detail: problem },
      { onConflict: "business_id,user_id,brief_day" },
    );
    if (logged.error) {
      // Without the log a second run today would send again, so stop here instead of mailing more people.
      return Response.json({ error: "could not save the send log", sent, failed }, { status: 500 });
    }
    await new Promise((r) => setTimeout(r, 600)); // Resend allows a few emails a second
  }
  return Response.json({ day: yesterday, recipients: people.length, sent, failed });
}
