# Meta inbox: Messenger and Instagram chats inside Verity

Owner decision (2026-12-24): build the system complete before the stranger test and pilot sellers.
Sellers today use Chatfuel, Pancake and Botcake; Verity must do what they do and more, with AI that helps.
This piece pulls the old "COD chat confirm" and part of "Store connections" forward.

## Order of work

1. **Inbox (this PR).** Connect a Facebook Page (and its Instagram account). Buyer messages arrive in
   Verity's Inbox. The Chat Responder drafts a Taglish reply from the shop's own products and prices; a
   person checks and sends. "Make an order" opens Encode an order with the chat already in it.
2. **Comment automation.** "mine" / "how much" comments on posts and lives get a reply and a DM.
3. **Keyword answers and FAQ**, written by the AI from the product list, switched on per keyword.
4. **TikTok Shop and Shopee order sync.**
5. **Broadcasts and follow-ups**, including reminders to buyers who have not confirmed.

## How it works

- One Meta app (Verity's). Each seller presses **Connect Facebook Page** and picks their Pages in
  Facebook's own window. Verity keeps each Page's token **encrypted** (AES-256-GCM, key in
  `TOKEN_ENCRYPTION_KEY`) in a table nobody can read from the browser.
- Meta sends every new message to `/api/meta/webhook`. Verity checks Meta's signature
  (`META_APP_SECRET`) and drops anything unsigned, then files the message under its buyer's thread.
  The same message never shows twice.
- Replies go out through Meta's Send API as the Page. Meta allows a normal reply only within
  **24 hours** of the buyer's last message; Verity shows how much time is left and blocks a late send
  with a plain reason.
- Who sees the Inbox: owner, admin, staff and finance. Viewers and partners do not (buyer data).
- The AI never sends to a buyer by itself in this PR: it drafts, a person sends ("Ask me first").

## Settings (Vercel, server only)

| Name | What |
|---|---|
| `META_APP_ID` | The Meta app's ID (public, but kept with the others) |
| `META_APP_SECRET` | Meta app secret: checks webhook signatures and swaps login codes |
| `META_VERIFY_TOKEN` | Any long random text; the same text goes in Meta's webhook setup |
| `TOKEN_ENCRYPTION_KEY` | 64 hex characters (32 random bytes); encrypts Page tokens |
| `SUPABASE_SECRET_KEY` | Already set (Daily Brief); the webhook files messages with it |

Without them, the Inbox page explains what is missing and nothing else changes.

## Meta side (owner, with Claude preparing)

1. Meta developer account, then a **Business** app with the Messenger and Instagram products.
2. Webhook: callback `https://<site>/api/meta/webhook`, verify token = `META_VERIFY_TOKEN`; subscribe to
   `messages`, `messaging_postbacks`, `message_echoes` (Page) and `messages` (Instagram).
3. Facebook Login for Business: valid redirect `https://<site>/api/meta/callback`.
4. While the app is in development, it works for Pages of people who have a role on the app: enough
   to test with our own Page. **App Review and Business Verification** are needed before other sellers
   can connect (permissions `pages_messaging`, `pages_show_list`, `pages_manage_metadata`,
   `instagram_basic`, `instagram_manage_messages`, `business_management`).

## Auto-reply (the bot answers buyers)

- The switch and the monthly AI budget are on the Verity Bot page. **Off by default.**
- The message and its job are saved in one step (`bot_jobs`, one job per chat). The webhook answers Meta, waits a few
  seconds for more messages, then `lib/ai/autoReply.ts` decides with the same code as the test chat and sends.
- A person's reply, in Verity or in Meta's own inbox, pauses the bot in that chat until **Resume bot** or **Mark done**.
  Facebook's own instant replies look the same as a person, so turn them off in Meta Business Suite.
- The server marks a reply as "on its way" before sending. If it stops right there, the reply is never sent again and
  a person is asked to look.
- Missed jobs are picked up after the next buyer message, or by `GET /api/cron/bot` with `Authorization: Bearer <CRON_SECRET>`.
  A timer in the database (`20261231000002_bot_timer.sql`) looks every minute and calls the route only when a chat is stuck.
  It needs a secret named `cron_secret` in Supabase Vault, the same text as `CRON_SECRET` in Vercel. Change one, change both.
  The site's address is written in `bot_wake()`: change it there when the domain changes.
- Photos and files go to a person. A finished order waits in the Inbox until a person checks and saves it.

## Checks

- Unit tests: signature check, webhook parsing (Messenger, Instagram, echoes), 24-hour window, token encryption.
- Database check 17: tokens unreadable by members; inbox rows only for owner/admin/staff/finance; no direct inserts.
- Database check 20: one job per chat, locks, pause, 24 hours, the bot's own echo, who may touch what.
- Database check 21: the timer calls only for a stuck chat, and only with a key.
- End-to-end (`e2e/auto.cjs`): two quick messages get one answer, a whole order, take over and resume.
- End-to-end: a signed fake webhook creates a thread; an unsigned one is refused; a reply goes to a fake
  Graph API; the AI draft fills the reply box; "Make an order" opens Encode an order with the chat.
