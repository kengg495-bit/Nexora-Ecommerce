# Roles and AI plan: Admin, Finance, Staff (encoders and creatives)

Decided by Kenneth on 2026-12-18. The website is organised around three kinds of people:

| Role | Who | Focus now? |
| --- | --- | --- |
| **Admin** | Owner and admins who run the business | **Yes** |
| **Staff: encoders and responders** | Answer customer chats, encode orders, book shipments | **Yes** |
| **Staff: creatives** | Edit videos, make product photos and posts | **Yes** |
| **Finance** | Remittances, payouts, expenses, cash | Later (the profit engine from Phase 2 already covers the base) |

AI agents do the routine work for each role. A person approves anything that sends a message to a customer,
spends money, or changes a number.

## 1. Roles and what each can see

Today the database has the roles `owner`, `admin`, `staff`, `viewer` and `partner`. The plan:

- Add a **`finance`** role: sees money (costs, profit, remittances, expenses) and can upload courier and payout
  reports. Cannot manage the team or settings.
- Give staff a **job**: `encoder` or `creative` (a column on the membership, not a new role). Both stay unable to
  see costs and profit, which the database already enforces.

| | Admin | Finance | Encoder | Creative |
| --- | :-: | :-: | :-: | :-: |
| Profit, costs, margins | ✅ | ✅ | — | — |
| Orders and buyer details | ✅ | ✅ | ✅ | — |
| Customer chats | ✅ | — | ✅ | — |
| Upload orders | ✅ | ✅ | ✅ | — |
| Courier and payout reports, expenses | ✅ | ✅ | — | — |
| Content board, videos, product photos | ✅ | — | read | ✅ |
| Approve AI actions | ✅ | money ones | — | — |
| Team, roles, settings | ✅ | — | — | — |

## 2. Screens

### Admin
1. **Home**: today's pulse (sales, profit, money owed, problems), as now.
2. **Approvals**: everything an AI agent or a staff member wants to do that needs an OK, in one list.
   Examples: reply drafts flagged as risky, a refund, a video ready to post, an ad to pause.
3. **Tasks and team**: assign work (encode these orders, edit this video), see who is doing what and how fast.
4. **Team, roles, activity log, settings**: as now, plus the new roles and jobs.

### Staff: encoders and responders
1. **My queue**: one list of work for the shift: chats waiting for an answer, orders to encode, parcels to book.
2. **Inbox**: chats from Messenger, Instagram and later TikTok. The AI drafts the reply in Taglish, using the
   product list and shop rules. The staff member edits and sends. Easy questions can be answered by the AI alone
   once the admin turns that on.
3. **Encode an order**: paste a chat or drop a screenshot (chat, GCash or bank receipt). The AI fills in the order
   (buyer, address, items, payment). The staff member checks and saves. Duplicate orders are flagged.
4. **Orders and shipments**: what is now on the Orders page, with booking and tracking.

### Staff: creatives
1. **Content board**: brief → editing → for review → approved → posted. The admin writes the brief or the AI
   suggests one from best sellers.
2. **Video helpers** (upload raw footage, get drafts back):
   - Taglish captions with word timing, burned into the video or as a file.
   - Silences and dead air cut out automatically.
   - Long video → several 9:16 clips for Reels and TikTok.
   - Product photos with the background removed.
3. **Library**: finished videos and photos per product, with which ones sold best.

Creatives keep using CapCut or their own editor for the creative part. Verity handles the brief, the boring steps,
review and the library. Building a full video editor is not planned now (see OpenCut below if that changes).

### Finance (later)
Remittance and payout matching (built in Phase 2), fee mismatches, expenses, cash flow, and a monthly close.

## 3. AI agents and the open-source tools that fit

Checked on GitHub on 2026-12-18 (stars and last update from GitHub search). **Confirm each license file before
using code**, especially where it says "check".

### Core for every agent
| Tool | ★ | License | Use |
| --- | --: | --- | --- |
| [vercel/ai](https://github.com/vercel/ai) (AI SDK) | 28.6k | Apache-2.0 (check) | **Main pick.** Agents, tool calls and structured output in our Next.js code. Works with Claude and OpenAI. |
| [triggerdotdev/trigger.dev](https://github.com/triggerdotdev/trigger.dev) | 17.0k | Apache-2.0 | **Pick for long jobs** (video processing, big imports) that cannot run inside a web request. Cloud or self-host. |
| [mastra-ai/mastra](https://github.com/mastra-ai/mastra) | 30.3k | Apache-2.0 core, enterprise folder separate (check) | Alternative agent framework in TypeScript if the AI SDK alone gets too thin. |
| [openai/openai-agents-js](https://github.com/openai/openai-agents-js) | 4.1k | MIT | Alternative; ties us closer to one provider. |
| [langfuse/langfuse](https://github.com/langfuse/langfuse) | 38.8k | MIT except `ee/` | See every AI step, cost and mistake. |
| [promptfoo/promptfoo](https://github.com/promptfoo/promptfoo) | 28.6k | MIT | Automatic tests for Taglish replies before we change a prompt. |

Approvals are our own: an agent writes a "pending action" row in Supabase, the Approvals screen shows it, and it
runs only after a person says yes. This keeps money and customer messages safe.

### Responder agent (encoders)
| Tool | ★ | License | Use |
| --- | --: | --- | --- |
| [chatwoot/chatwoot](https://github.com/chatwoot/chatwoot) | 41.6k | MIT core, `enterprise/` separate (check) | Shared inbox for Messenger, Instagram, WhatsApp with human handoff. Our AI plugs in as its bot. No TikTok DMs: that needs our own connector. |
| Claude or OpenAI API | | paid API | Writing the Taglish replies. Cheaper than hosting our own model at our size. |
| pgvector in Supabase | | PostgreSQL | Lets the AI look up products, prices and shop rules for each shop only. |

### Encoder agent (chat or screenshot → order)
| Tool | ★ | License | Use |
| --- | --: | --- | --- |
| AI SDK structured output with a vision model | | | **Main pick.** Reads a chat or a GCash or bank screenshot and returns the order fields. |
| [PaddlePaddle/PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) | 94.6k | Apache-2.0 | Cheap OCR fallback for receipts if vision calls get expensive. |
| [naptha/tesseract.js](https://github.com/naptha/tesseract.js) | 38.9k | Apache-2.0 | OCR in the browser, free, lower accuracy. |
| [docling-project/docling](https://github.com/docling-project/docling) | 72.1k | MIT | Turns PDF remittance and payout reports into tables (also useful for Finance). |
| [microsoft/markitdown](https://github.com/microsoft/markitdown) | 202.5k | MIT | Turns Word and Excel files into text for the AI. |

Skip for now: MinerU (custom license, check before use), zerox (no update since May 2025).

### Creative agent (video and photos)
| Tool | ★ | License | Use |
| --- | --: | --- | --- |
| [m-bain/whisperX](https://github.com/m-bain/whisperX) | 26.9k | BSD-2-Clause | **Captions** with word timing. Test Taglish accuracy first. |
| [SYSTRAN/faster-whisper](https://github.com/SYSTRAN/faster-whisper) | 27.6k | MIT | Faster speech-to-text if word timing is not needed. |
| [WyattBlue/auto-editor](https://github.com/WyattBlue/auto-editor) | 6.5k | Unlicense | **Cuts silences** automatically. |
| [mutonby/openshorts](https://github.com/mutonby/openshorts) | 10.7k | MIT | **Long video → 9:16 clips.** Use as a reference or a base. |
| FFmpeg | | LGPL/GPL by build | Rendering and format changes behind all of the above. |
| [danielgatis/rembg](https://github.com/danielgatis/rembg) | 26.2k | MIT | **Product photo backgrounds.** |
| [remotion-dev/remotion](https://github.com/remotion-dev/remotion) | 80.1k | Own license (check) | Video templates in React (price drops, new arrivals). Free only for very small companies; a company license is needed beyond that. |
| [OpenCut-app/OpenCut](https://github.com/OpenCut-app/OpenCut) | 100.6k | MIT | Open-source CapCut alternative for the web. Only if we later decide to build an editor inside Verity. |
| [Wan-Video/Wan2.2](https://github.com/Wan-Video/Wan2.2), [Lightricks/LTX-Video](https://github.com/Lightricks/LTX-Video) | 20.2k, 11.8k | Apache-2.0 | AI-generated video clips. Later: they need expensive GPUs. |

Avoid: imgly background-removal-js (AGPL), ComfyUI as part of the product (GPL; fine for internal experiments),
OpenVoice voice cloning (no update since April 2025, and voice cloning needs clear consent).

Video work cannot run on Vercel. It needs a worker with FFmpeg (and a GPU for Whisper at speed), started by
Trigger.dev or a small rented server. Budget for this before launching the creative helpers.

### Finance agent (later)
The matching stays in SQL (already built and tested). The AI only explains mismatches and drafts claims.
Docling reads PDF reports. [midday-ai/midday](https://github.com/midday-ai/midday) (AGPL-3.0) is a good example of
receipt matching to learn from, but its code must not be copied into Verity.

## 4. Build order (proposal)

1. **Roles and jobs**: `finance` role, encoder and creative jobs, sidebar per role, permissions in the database.
2. **Approvals inbox** and the "pending action" table: the safety base for every agent.
3. **Encoder**: "Encode an order" from a pasted chat or screenshot, with duplicate check.
4. **My queue** for encoders, then the **Inbox** with Chatwoot and AI reply drafts (needs Meta app review for
   Messenger and Instagram, which takes time, so start the review early).
5. **Creatives**: content board and library first (no AI), then captions, silence cut and clips on a video worker.
6. **Finance** screens on top of the Phase 2 engine.

## 5. Open questions
- Which model for Taglish replies: compare Claude and OpenAI on 50 real chats with promptfoo.
- Video worker hosting and monthly cost (Trigger.dev cloud machines vs a rented GPU).
- Meta app review for Messenger and Instagram: needs the business verified and a privacy policy URL on our domain.
