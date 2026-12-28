// Picks up bot jobs that were missed, for example when the server stopped halfway. The webhook does the same
// after every message; a timer that calls this with "Authorization: Bearer <CRON_SECRET>" covers quiet hours.
import { runBot } from "@/lib/ai/autoReply";
import { adminDb, metaMissing } from "@/lib/meta/graph";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return Response.json({ error: "not allowed" }, { status: 401 });
  if (metaMissing().length) return Response.json({ skipped: "The inbox is not switched on." });
  return Response.json({ worked: await runBot(adminDb(), []) });
}
