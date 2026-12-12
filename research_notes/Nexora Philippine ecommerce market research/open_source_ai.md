# Open-Source AI and Software Tools for Building Nexora

Research date: 2026-12-12. Target stack: Next.js/TypeScript, Supabase/Postgres, Python, n8n, OpenAI/Claude APIs.

**Method note (read first):** GitHub's API (`api.github.com`), `huggingface.co`, `docs.n8n.io` and `repos.ecosyste.ms` were blocked from this research session. Star counts below come from fetching the GitHub repo HTML pages, verified on 2026-12-12 where marked **[verified]**. Rows marked **[not re-verified]** list the license as it stood in the repo LICENSE at the researcher's knowledge cutoff; they were not fetched this session. **Confirm every [not re-verified] license against the repo's LICENSE file before committing.** I could not reliably get last-commit dates from the fetched HTML; the activity signals noted are what the pages showed.

## Customer service / chat platforms (Messenger, IG, TikTok, human handoff, licenses)

### Takeaway
**Chatwoot (MIT, ~41.3k stars)** is the best open-source base for an omnichannel inbox with a human handoff. It ships Facebook, Instagram, WhatsApp and Telegram channels plus a "Captain" AI agent. **No open-source tool found has a native TikTok DM channel.** Dify's license **forbids multi-tenant operation without written permission**. n8n's Sustainable Use License forbids offering n8n to paying customers. Typebot is now FSL, which bars selling access to it. Flowise was **archived in Aug 2026**. Rasa OSS is in **maintenance mode**. Use these as internal tools or avoid them, and build the customer-facing AI layer yourself on Chatwoot plus the Vercel AI SDK or LangGraph.

### Cited Findings
- **Chatwoot** — 41.3k stars, 10.1k forks; "Released under the MIT License"; channels: website live chat, email, Facebook, Instagram, Twitter, WhatsApp, Telegram, Line, SMS. It includes "Captain", an AI agent that "helps automate responses, handle common queries". It also has auto-assignment, agent capacity, teams, automation and a Dialogflow integration. The repo has an `enterprise` folder, and the page did not state its license terms. TikTok is not listed. [verified] — [GitHub chatwoot/chatwoot](https://github.com/chatwoot/chatwoot)
- **Dify** — The LICENSE is Apache 2.0 with added conditions: "Unless explicitly authorized by Dify in writing, you may not use the Dify source code to operate a multi-tenant environment." A tenant is defined as "one tenant corresponds to one workspace." You also "may not remove or modify the LOGO or copyright information in the Dify console or applications". This logo rule does not apply to uses that do not involve the Dify frontend. [verified] — [Dify LICENSE](https://github.com/langgenius/dify/blob/main/LICENSE)
- **n8n (Sustainable Use License)** — "You may use or modify the software only for your own internal business purposes or for non-commercial or personal use." It also says: "You may distribute the software or provide it to others only if you do so free of charge for non-commercial purposes." The license is non-sublicensable. Files with `.ee` in their name or directory require an n8n Enterprise License. [verified] — [n8n LICENSE.md](https://github.com/n8n-io/n8n/blob/master/LICENSE.md)
- **Typebot** — 10.7k stars. It has moved from AGPLv3 to the Functional Source License (FSL). Client-facing bots and agency work on a self-hosted instance are allowed. You "cannot commercialize the access to your instance or offer services for hosting Typebot instances". Integrating the Typebot editor into software you sell counts as competing with Typebot Cloud. Code becomes Apache 2.0 after two years. Some mirrors still show AGPL badges, which are out of date. — [GitHub baptisteArno/typebot.io](https://github.com/baptisteArno/typebot.io); [Typebot is now fair source](https://typebot.io/blog/typebot-is-now-fair-source); [Typebot self-hosting docs](https://docs.typebot.com/self-hosting)
- **Botpress** — 15k stars, MIT. The public repo holds integrations, CLI/SDK, API client and example bots. The full platform is Botpress Cloud, and on-prem v12 lives in a separate repo. A `hitl` file exists, but the page did not confirm Messenger/IG or handoff details. [verified] — [GitHub botpress/botpress](https://github.com/botpress/botpress)
- **Rasa** — 21.4k stars, Apache-2.0. "Rasa Open Source is currently in maintenance mode." Users are directed to Hello Rasa and CALM, which are commercial. [verified] — [GitHub RasaHQ/rasa](https://github.com/RasaHQ/rasa)
- **Flowise** — 55.6k stars, Apache-2.0. "This repository was archived by the owner on Aug 13, 2026. It is now read-only." It is no longer accepting security reports. Workday acquired Flowise on Aug 14, 2025. — [GitHub FlowiseAI/Flowise](https://github.com/FlowiseAI/Flowise); [Flowise sunset page](https://flowiseai.com/sunset); [Workday press release](https://newsroom.workday.com/2025-08-14-Workday-Acquires-Flowise,-Bringing-Powerful-AI-Agent-Builder-Capabilities-to-the-Workday-Platform)
- **LibreChat** — about 48.1k stars, MIT, latest highlighted release v0.8.9. It offers a no-code agent builder, MCP, a RAG API, multi-user OAuth/LDAP and admin roles. It is described as a self-hosted "privacy-focused interface", meaning an internal ChatGPT-style UI rather than an omnichannel customer service tool. Agent Channels (beta) covers Slack only. [verified] — [GitHub danny-avila/LibreChat](https://github.com/danny-avila/LibreChat)

### Inferences
- Recommended architecture: Chatwoot (MIT) as the inbox and handoff layer for Messenger and IG, with Nexora's own AI service attached as a Chatwoot agent bot through webhooks or the API. The AI service would be built with Vercel AI SDK or LangGraph on Supabase. Chatwoot's MIT license allows embedding it in a commercial multi-tenant SaaS, but the `enterprise` folder should be checked.
- TikTok customer DMs will need a custom integration against TikTok's own APIs. No open-source connector was found.
- n8n is fine for Nexora's **internal** automations. Exposing n8n workflows or the editor to paying merchants likely requires an n8n Embed/Enterprise license.
- Dify cannot be used as the per-merchant multi-tenant engine without a written license from LangGenius. Running it for internal prototyping is fine.
- Typebot is fine for building Nexora's own client-facing flows. Selling Typebot-editor access to merchants violates FSL.
- Avoid building on Flowise, since it is archived with no security fixes, and on Rasa OSS, which is in maintenance mode.

### Gaps
- Whether Chatwoot's Instagram/Messenger channels support Meta's Handover Protocol, and the license of the Chatwoot `enterprise/` folder. Both were not visible on the README.
- Typebot's WhatsApp/Messenger channel support and paid-feature gating are unconfirmed. One third-party claim says WhatsApp needs a paid license, and this was not verified.
- Botpress Messenger/IG integration specifics and the license of its cloud runtime were not verified.
- Last-commit dates for all repos could not be retrieved because the GitHub API was blocked.

## RAG and vector stack (pgvector, LlamaIndex, LangChain/LangGraph, Vercel AI SDK, Haystack)

### Takeaway
For a Supabase/Next.js team the lowest-friction stack is **pgvector inside Supabase**, the **Vercel AI SDK** in TypeScript for chat and tool calls, and **LangGraph** in Python or JS for approval-gated agents. All are permissively licensed. LlamaIndex and Haystack are optional Python ingestion layers.

### Cited Findings
- **pgvector** is the Postgres vector-similarity extension, enabled natively in Supabase. License: PostgreSQL License. [not re-verified] — [GitHub pgvector/pgvector](https://github.com/pgvector/pgvector)
- **Vercel AI SDK** is a TypeScript toolkit for streaming chat, tool calling, structured output and agents across OpenAI and Anthropic providers. License: Apache-2.0. [not re-verified] — [GitHub vercel/ai](https://github.com/vercel/ai)
- **LangGraph** is a framework for stateful agent graphs with checkpointing and human-in-the-loop interrupts, available in Python and JS. License: MIT. [not re-verified] — [GitHub langchain-ai/langgraph](https://github.com/langchain-ai/langgraph); [LangGraph.js](https://github.com/langchain-ai/langgraphjs)
- **LangChain** — MIT. [not re-verified] — [GitHub langchain-ai/langchain](https://github.com/langchain-ai/langchain)
- **LlamaIndex** handles data ingestion, parsing and indexing for RAG. License: MIT. [not re-verified] — [GitHub run-llama/llama_index](https://github.com/run-llama/llama_index)
- **Haystack** (deepset) is a Python RAG and agent pipeline framework. License: Apache-2.0. [not re-verified] — [GitHub deepset-ai/haystack](https://github.com/deepset-ai/haystack)

### Inferences
- The "suggest action, human approves" pattern (pause ads, reorder stock) maps directly onto LangGraph interrupts. In TypeScript, the same pattern is AI SDK tool calls that write a "pending action" row to Supabase and wait for approval in the UI before execution.
- Tenant isolation for RAG can be enforced with Supabase Row Level Security on the embeddings table, which avoids running a separate vector database.

### Gaps
- Current star counts and release cadence for these libraries were not fetched because of the tool budget and the GitHub API block.

## Open-weight models for Taglish/Filipino and self-hosting cost

### Takeaway
**SEA-LION v4** from AI Singapore, built on Gemma 3 27B and on Qwen3-32B, is the strongest documented open model for Filipino. The Gemma variant ranked #1 for Filipino on SEA-HELM. At small scale, hosted APIs are almost certainly cheaper than self-hosting a 27–32B model, but no hard cost benchmark was found this session.

### Cited Findings
- SEA-LION v4 (Gemma 3 27B based) is multimodal and ranked #4 of 55 on the SEA-HELM leaderboard. It is #1 for Tamil and Filipino, with a Filipino score of 74.53 versus 74.09 for base Gemma 3-27B. It is described as commercially permissive. — [Google DeepMind Gemmaverse: SEA-LION v4](https://deepmind.google/models/gemma/gemmaverse/sea-lion-v4/); [MarkTechPost](https://www.marktechpost.com/2025/08/25/sea-lion-v4-multimodal-language-modeling-for-southeast-asia/)
- Qwen-SEA-LION-v4 is built on Qwen3-32B and was announced on Nov 24, 2025. Its post-training covers SEA languages including Filipino, and it can run on a 32 GB RAM laptop. — [Alibaba Cloud press release](https://www.alibabacloud.com/press-room/alibaba-qwen-powers-ai-singapore-latest-llm)
- Qwen-SEA-LION-v4.5-27B-IT is fine-tuned on Burmese, Indonesian, Filipino, Malay, Tamil, Thai and Vietnamese, with a 262K context. This comes from a search snippet; the model card could not be fetched. — [Hugging Face model card](https://huggingface.co/aisingapore/Qwen-SEA-LION-v4.5-27B-IT)
- The SEA-LION paper describes the model family and the SEA-HELM evaluation. — [arXiv 2504.05747](https://arxiv.org/abs/2504.05747)
- **SeaLLMs** (DAMO-NLP-SG) is an alternative SEA-focused model family. [not re-verified] — [GitHub DAMO-NLP-SG/SeaLLMs](https://github.com/DAMO-NLP-SG/SeaLLMs)
- Serving options: **vLLM** (Apache-2.0) and **Ollama** (MIT). [not re-verified] — [vLLM](https://github.com/vllm-project/vllm); [Ollama](https://github.com/ollama/ollama)

### Inferences
- License pitfalls: Gemma-based SEA-LION variants inherit Google's Gemma Terms of Use, which include a prohibited-use policy. Llama-based variants inherit the Llama Community License, which has an acceptable-use policy and attribution requirements. Qwen3-based variants are generally Apache-2.0. Check each SEA-LION model card's license field before deploying.
- At early-stage volume (thousands, not millions, of conversations a month), GPU rental for a 27–32B model running 24/7 will likely cost more than Claude or OpenAI small-model API spend. Self-hosting makes sense mainly for data residency, offline use, or very high volume. This is reasoning, not a sourced benchmark.
- A practical route is to use frontier APIs for production Taglish chat, and use SEA-LION as an evaluation baseline or a cheap classifier/fallback.

### Gaps
- Hugging Face model cards were blocked, so the exact license per SEA-LION v4/v4.5 variant could not be confirmed.
- No sourced cost comparison of self-hosting versus APIs at Nexora's scale was found.
- No benchmark specifically on code-switched Taglish (as opposed to formal Filipino) was found.

## Demand / sales forecasting (Prophet, statsforecast, Darts, TimesFM, Chronos)

### Takeaway
Start with **Nixtla statsforecast** (fast classical baselines like AutoETS and AutoARIMA) and add **Chronos-2** (Apache-2.0) for zero-shot forecasting on SKUs with sparse history. Avoid **TimesFM 3.0**, whose weights are reported to carry a non-commercial license. TimesFM 2.5 is reported as Apache-2.0.

### Cited Findings
- Chronos-2 is a 120M-parameter, encoder-only time series foundation model for zero-shot forecasting, and supports multivariate and covariate inputs. License: Apache-2.0. — [Hugging Face autogluon/chronos-2](https://huggingface.co/autogluon/chronos-2/blob/main/README.md); [arXiv 2510.15821](https://arxiv.org/html/2510.15821v1); [AWS blog](https://aws.amazon.com/jp/blogs/news/introducing-chronos-2/)
- TimesFM 2.5 is reported as Apache-2.0 and commercially usable. This comes from secondary sources; Google's license file was not seen. — [MindStudio](https://www.mindstudio.ai/blog/timesfm-licensing-commercial-use); [DEV review](https://dev.to/andrew-ooo/timesfm-25-review-googles-time-series-foundation-model-14kp)
- TimesFM-3 (330M) is reported to be on Hugging Face under a **non-commercial** license. This is a single secondary report. — [The New Stack](https://thenewstack.io/?p=22835192)
- **statsforecast** (Apache-2.0), **Darts** (Apache-2.0) and **Prophet** (MIT). [not re-verified] — [Nixtla/statsforecast](https://github.com/Nixtla/statsforecast); [unit8co/darts](https://github.com/unit8co/darts); [facebook/prophet](https://github.com/facebook/prophet); [amazon-science/chronos-forecasting](https://github.com/amazon-science/chronos-forecasting); [google-research/timesfm](https://github.com/google-research/timesfm)

### Inferences
- New merchants with short sales history benefit most from zero-shot models like Chronos-2. Prophet's maintenance has slowed in recent years, so statsforecast or Darts are better long-term bets. The slowdown is not verified this session.
- Reorder suggestions can be built by combining a forecast with lead time and safety stock, then routing the result through the human-approval flow.

### Gaps
- Primary license text for TimesFM 2.5 and 3.0 was not verified. Prophet's current maintenance status was not verified.

## LLM observability, evals and guardrails (Langfuse, Helicone, promptfoo, Guardrails AI, NeMo, OpenLLMetry)

### Takeaway
**Langfuse** (MIT except `ee/` folders, about 38.5k stars, ClickHouse-owned since Jan 2026) is the default pick for self-hostable tracing, evals and prompt management. Pair it with **promptfoo** for CI regression tests of Taglish prompts. Use Guardrails AI or NeMo Guardrails only if you need structured validators or rails.

### Cited Findings
- **Langfuse** has about 38.5k stars. "This repository is MIT licensed, except for the `ee` folders." It offers OpenTelemetry-based tracing, LLM-as-judge and code evals, datasets and experiments, prompt versioning and a playground. It self-hosts via Docker Compose or a Helm chart, with Terraform for AWS, Azure and GCP. "Since January 2026 we're part of ClickHouse." [verified] — [GitHub langfuse/langfuse](https://github.com/langfuse/langfuse)
- **Helicone** is an LLM proxy and observability tool. License: Apache-2.0. [not re-verified] — [GitHub Helicone/helicone](https://github.com/Helicone/helicone)
- **promptfoo** provides prompt and model evals plus red-teaming CLI and CI. License: MIT. [not re-verified] — [GitHub promptfoo/promptfoo](https://github.com/promptfoo/promptfoo)
- **Guardrails AI** (Apache-2.0) and **NeMo Guardrails** (Apache-2.0). [not re-verified] — [guardrails-ai/guardrails](https://github.com/guardrails-ai/guardrails); [NVIDIA/NeMo-Guardrails](https://github.com/NVIDIA/NeMo-Guardrails)
- **OpenLLMetry** (Traceloop) provides OpenTelemetry instrumentation for LLMs. License: Apache-2.0. [not re-verified] — [traceloop/openllmetry](https://github.com/traceloop/openllmetry)

### Inferences
- Langfuse's `ee/` features, such as SSO, may need a license if Nexora exposes Langfuse to merchants. Using it internally under MIT is fine.

### Gaps
- Ownership changes for promptfoo and Helicone in 2025–2026 were not verified. Reports of acquisitions should be checked before relying on long-term OSS support.

## Dashboards and analytics (Metabase, Superset, Cube, Tremor, PostHog)

### Takeaway
For merchant-facing embedded dashboards in Next.js, building with **Tremor** or Recharts components on Supabase queries avoids BI license traps. **Superset** and **Cube** are Apache-2.0. **Metabase OSS is AGPL**, and its embedding and white-label features are paid. **PostHog** suits Nexora's own product analytics.

### Cited Findings
- **Metabase**: core is AGPL-3.0; interactive and white-label embedding is in the paid/enterprise edition. [not re-verified] — [metabase/metabase](https://github.com/metabase/metabase)
- **Apache Superset** — Apache-2.0. [not re-verified] — [apache/superset](https://github.com/apache/superset)
- **Cube** is a semantic layer that supports multi-tenant row-level security. Core license: Apache-2.0. [not re-verified] — [cube-js/cube](https://github.com/cube-js/cube)
- **Tremor** provides React dashboard components. License: Apache-2.0. [not re-verified] — [tremorlabs/tremor](https://github.com/tremorlabs/tremor)
- **PostHog**: MIT, with an `ee/` folder under a separate license. [not re-verified] — [PostHog/posthog](https://github.com/PostHog/posthog)

### Inferences
- AGPL (Metabase) is risky if it is modified and served to merchants over the network. It is acceptable for internal-only BI.

### Gaps
- Current star counts and activity were not fetched for this group.

## E-commerce / ops (OMS, Shopee / Lazada / TikTok Shop SDKs)

### Takeaway
No mature open-source multichannel connector for Shopee, Lazada and TikTok Shop was found. Python options are community-maintained (pyshopee, lazop-sdk), and TikTok Shop has only a Go community SDK. Plan to write thin in-house clients against the official open-platform APIs. Medusa (MIT) and Saleor (BSD-3) are headless commerce engines, not marketplace connectors.

### Cited Findings
- **pyshopee** (JimCurryWang) is a Python client for the Shopee Partners API. License: MIT. — [awesome.ecosyste.ms entry](https://awesome.ecosyste.ms/projects/github.com%2FJimCurryWang%2Fpython-shopee); [python-shopee fork](https://github.com/erickong0505/python-shopee)
- **lazop-sdk** on PyPI is an MIT package published by an individual, despite describing itself as from "Open Lazada". It is not official. — [PyPI lazop-sdk](https://pypi.org/project/lazop-sdk/)
- **ipfans/tiktok** is a Go SDK for the TikTok Shop Open Platform. No clearly official Python TikTok Shop SDK was found. — [GitHub ipfans/tiktok](https://github.com/ipfans/tiktok)
- Apideck sells a hosted unified API that includes TikTok Shop. It is a commercial product, not open source. — [Apideck](https://www.apideck.com/connectors/tiktok/sdk/python)
- **Medusa** (MIT), **Saleor** (BSD-3-Clause) and **Odoo Community** (LGPL-3.0; Enterprise modules proprietary). [not re-verified] — [medusajs/medusa](https://github.com/medusajs/medusa); [saleor/saleor](https://github.com/saleor/saleor); [odoo/odoo](https://github.com/odoo/odoo)

### Gaps
- Maintenance status of the community Shopee and Lazada SDKs, and whether official TikTok Shop SDKs (Java/Node/Go) now exist, were not verified.

## Multi-tenant SaaS foundations and license pitfalls summary

### Takeaway
The main license risks for a commercial multi-tenant SaaS are **Dify** (multi-tenant ban), **n8n** (internal use only), **Typebot FSL** (no reselling access), the **AGPL** tools (Metabase OSS) and **open-core `ee/` folders** (Langfuse, PostHog, Chatwoot `enterprise/`, n8n `.ee`). Permissive and safe choices include Chatwoot, LibreChat, Botpress SDK, Langfuse core, Vercel AI SDK, LangGraph, pgvector, Chronos-2, statsforecast, Superset, Cube, Medusa and Saleor. Supabase itself is Apache-2.0 [not re-verified] ([supabase/supabase](https://github.com/supabase/supabase)) and provides RLS-based tenant isolation.

### Cited Findings
- Dify: multi-tenant use prohibited without written authorization — [Dify LICENSE](https://github.com/langgenius/dify/blob/main/LICENSE)
- n8n: internal business, non-commercial or personal use only; `.ee` files need an Enterprise License — [n8n LICENSE.md](https://github.com/n8n-io/n8n/blob/master/LICENSE.md)
- Typebot FSL: no commercializing access to an instance — [Typebot docs](https://docs.typebot.com/self-hosting)
- Langfuse: MIT except `ee` — [langfuse](https://github.com/langfuse/langfuse)
- Flowise archived with no security fixes — [Flowise sunset](https://flowiseai.com/sunset)
- TimesFM-3 weights reported as non-commercial — [The New Stack](https://thenewstack.io/?p=22835192)

### Inferences
- Keep a license register (SPDX ID, `ee/` usage, network-exposure status) and have counsel review the n8n and Dify usage specifically.

### Gaps
- Model licenses (Gemma Terms, Llama Community License) were not re-read this session.
