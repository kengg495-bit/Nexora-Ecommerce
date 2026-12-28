// What the auto-reply worker decides without a database: which buyer messages wait for an answer, and what a
// failed send means. Pure, so it can be tested.
import type { BotMessage } from "./shopBot.ts";

export type QueueMessage = {
  id: string; direction: "in" | "out"; body: string; attachments: unknown[] | null; by_ai: boolean; sent_by: string | null; bot_done: boolean; created_at: string;
};

const DAY = 86_400_000;
const time = (m: QueueMessage) => new Date(m.created_at).getTime();
/** Sent by the bot itself, not a draft a person sent. */
export const fromBot = (m: { direction: string; by_ai: boolean; sent_by: string | null }) => m.direction === "out" && m.by_ai && !m.sent_by;

/**
 * Splits a chat (oldest first) into the buyer messages still waiting and everything before them. Messages a
 * person already replied to, or older than Meta's 24 hours, do not wait.
 */
export function waiting(rows: QueueMessage[], now = Date.now()) {
  const person = Math.max(0, ...rows.filter((m) => m.direction === "out" && !fromBot(m)).map(time));
  const isWaiting = (m: QueueMessage) => m.direction === "in" && !m.bot_done && time(m) > person && now - time(m) < DAY;
  const pending = rows.filter(isWaiting);
  const all: BotMessage[] = rows.filter((m) => !isWaiting(m) && m.body.trim())
    .map((m) => ({ from: m.direction === "in" ? "buyer" : "shop", text: m.body.slice(0, 2000) }));
  return {
    pending, all,
    text: pending.map((m) => m.body.trim()).filter(Boolean).join("\n").slice(0, 1500),
    hasFile: pending.some((m) => (m.attachments ?? []).length > 0),
  };
}

const squeeze = (s: string) => s.replace(/\s+/g, "");
/** After a stop halfway: the bot's message that shows this reply did go out, when there is one. */
export const sentAlready = (sending: string, rows: QueueMessage[]) =>
  rows.filter((m) => fromBot(m) && squeeze(m.body) === squeeze(sending)).at(-1) ?? null;

/**
 * What to do when Meta did not take a reply, by Meta's error code. "again": busy or too many calls, nothing was
 * sent. "person": refused, a person must look. "unsure": no clear answer, so it may have been sent: never resend.
 */
export function sendFailure(code: number | null | undefined): "again" | "person" | "unsure" {
  if (code === null || code === undefined) return "unsure";
  return [1, 2, 4, 17, 32, 613].includes(code) ? "again" : "person";
}
