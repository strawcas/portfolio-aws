# Chocnut agent development plan

Chocnut is Joseph's portfolio agent. The next release will use GPT Luna through OpenRouter to answer questions about Joseph's projects, skills, and experience. The agent will ground replies in the verified portfolio profile and use recent conversation history that survives reloads in the same browser tab. Check each item when its acceptance criteria are verified. The checked baseline items describe behavior present in the Next.js source. [Chatbot requirements](CHATBOT.md) · [Python migration cutover](CONVERT_PYTHON_PLAN.md#phase-7--switch-production-traffic-and-retire-nextjs)

## Phase 1 — Record the existing chatbot

- [x] Identify the floating launcher and chat panel in the shared Next.js layout and the standalone `/chat` page. [Shared layout](../src/app/layout.js) · [Standalone page](../src/app/chat/page.jsx)
- [x] Record the current browser contract. Both chat surfaces send recent `{ role, text }` messages to `POST /api/chat` and read a `{ reply }` response. [Launcher](../src/_components/Chatbot.jsx) · [Chat route](../src/app/api/chat/route.js)
- [x] Record the existing provider and limits. The route uses Gemini with a server-side key and checks for 1–20 messages, `user` or `model` roles, and text up to 4,000 characters per message. Each browser surface sends up to 19 messages. [Chat route](../src/app/api/chat/route.js)
- [x] Record the current memory and profile sources. The transcript lives in React state and resets on reload. The system instruction uses a structured profile and imports portfolio project and contact data. [Launcher](../src/_components/Chatbot.jsx) · [Portfolio profile](../src/_data/chatbot-profile.js)

**Complete when** the existing chat surfaces, browser contract, provider, limits, and profile sources are recorded.

## Phase 2 — Confirm release decisions

- [x] Use FastAPI for the floating launcher, `/chat`, and `POST /api/chat` at the Python cutover. [Python migration cutover](CONVERT_PYTHON_PLAN.md#phase-7--switch-production-traffic-and-retire-nextjs)
- [x] Use `sessionStorage` with a visible **Clear chat** action and a notice covering tab storage and provider transmission.
- [x] Retain and send up to 16 messages and 12,000 characters total. Keep the latest question and discard the oldest turns as needed. Limit questions to 4,000 characters, replies to 2,400 characters and 480 generated tokens, and incoming request bodies to 80 KiB.
- [x] Limit requests to 10 per IP per minute per process. Start with a proposed $5 monthly ceiling on the dedicated production key. Use one model with no automatic retry or fallback and show “I couldn't reply just now. Please try again in a moment.” [OpenRouter key limits](https://openrouter.ai/docs/api/api-reference/api-keys/create-keys)

**Complete when** the release runtime, memory behavior, privacy notice, limits, and fallback policy are recorded.

## Phase 3 — Connect the agent to GPT Luna

- [x] Verify the catalog's model ID and listed price. OpenRouter lists `openai/gpt-6-luna` at $0.10 per million input tokens and $0.50 per million output tokens before provider or cache variation. The chat completions API documents the completion limit, reasoning, and routing options. Confirm live routing with the configured key before release. [GPT-6 Luna model listing](https://openrouter.ai/openai/gpt-6-luna/) · [Chat completions API](https://openrouter.ai/docs/api/api-reference/chat/create-a-chat-completion)
- [x] Default the server-only `OPENROUTER_MODEL` to the verified GPT Luna ID and read `OPENROUTER_API_KEY` on the server. Send the verified profile instruction separately from the transcript. [Local setup](../README.md#run-chocnut-locally)
- [x] Translate the browser's `model` role to OpenRouter's `assistant` role. Preserve the `POST /api/chat` request and `{ reply }` response contract across both chat surfaces and update provider-specific labels.
- [x] Apply a 20-second provider timeout with no automatic fallback. Return a friendly error for missing configuration, timeouts, throttling, and malformed or empty replies.

**Complete when** Chocnut returns a valid reply from GPT Luna through OpenRouter and each failure path has a predictable visitor-facing result.

## Phase 4 — Add tab-session conversation history

- [x] Save the transcript in `sessionStorage` and restore validated messages after a same-tab reload. Start a fresh chat when stored data is missing, invalid, outdated, or unavailable.
- [x] Add a keyboard-accessible **Clear chat** action that clears storage and visible state. Cancel or discard any pending reply after clearing.
- [x] Bound the stored and transmitted history using the agreed limits. Drop older turns as needed and keep the newest question in the next request.
- [x] Show the privacy notice beside the chat. Explain tab-scoped storage, transmission to OpenRouter and the selected model provider, and how to clear the transcript. Ask visitors to keep sensitive details out of chat.

**Complete when** a reload restores valid history in the same tab, clearing the chat removes it, and unavailable storage leaves chat usable.

## Phase 5 — Apply accuracy, privacy, and abuse controls

- [x] Ground answers in the structured portfolio profile. Preserve course-project labels, distinguish recent learning from demonstrated experience, and direct visitors to supplied links when relevant. Ask Chocnut to acknowledge gaps in the profile. [Verified profile](../src/_data/chatbot-profile.json)
- [x] Treat visitor messages and restored transcripts as untrusted data. Keep system instructions on the server, validate roles and message shape, and enforce request and response limits before content reaches its next destination.
- [x] Render replies as plain text and keep Chocnut's capabilities limited to answering portfolio questions. Verify the prompt describes those capabilities accurately.
- [x] Apply the per-IP rate limit before contacting OpenRouter. Keep prompts, replies, and credentials out of routine logs. Record sanitized error and token-count metadata for operations.

**Complete when** invalid requests stop before the provider call, replies render safely, and the app enforces the agreed limits.

## Phase 6 — Verify the release candidate

- [x] Test the launcher and `/chat` on desktop and mobile. Check opening and closing, keyboard focus, loading and error states, and the browser contract.
- [x] Test same-tab reload, invalid or disabled storage, **Clear chat** during an active request, and history trimming. Verify that a cleared transcript stays empty after reload.
- [x] Use mock provider responses to test invalid roles, oversized requests, throttling, timeouts, empty replies, and provider errors. Confirm the response and logs exclude provider secrets and visitor chat text.
- [ ] Test representative portfolio questions and follow-ups that depend on recent conversation context. Include questions the profile cannot answer and visitor text that tries to override the profile. Compare replies and links with the verified portfolio data.

**Complete when** the browser and server checks pass and sample replies reflect the verified profile.

The automated suite verifies the prompt, transcript, and error handling with
simulated provider replies. Run the remaining questions against GPT Luna with
the configured OpenRouter key before release.

## Phase 7 — Stage and release

- [ ] Configure GPT Luna and server credentials in the chosen staging environment. Confirm provider routing, privacy and retention settings, and account spending limits before sending visitor traffic.
- [ ] Smoke-test chat on staging with GPT Luna. Verify the privacy notice, bounded history, error handling, and sanitized logs. Record the previous working deployment and rollback steps.
- [ ] Release after staging passes. Smoke-test chat in production, check errors and provider spend, and restore the previous deployment if the release checks fail.
- [ ] Update `CHATBOT.md` with the shipped runtime, provider, memory behavior, and limits. Keep portfolio skills, project data, and sample questions aligned with the verified profile. [Profile maintenance](CHATBOT.md#profile-maintenance)

**Complete when** the production smoke test passes and the chatbot guide reflects the released behavior.

Give staging and production separate OpenRouter keys and set
`OPENROUTER_MODEL=openai/gpt-6-luna`. Confirm the production key's credit limit and
choose a smaller credit limit for staging. Review provider routing and
retention and disable optional prompt logging before sending visitor traffic.
The app requests routing with data collection denied and provider fallback
disabled. Check that the configured account can route requests with those
settings. [OpenRouter routing and privacy controls](https://openrouter.ai/docs/guides/routing/provider-selection)

The app rate-limits by the client address resolved by Uvicorn. On Elastic
Beanstalk, configure `FORWARDED_ALLOW_IPS` with only the trusted reverse proxy
and load balancer addresses or CIDRs and keep the load balancer in append
mode. Verify on staging that different clients have separate quotas and
forged forwarded addresses cannot reset a client's quota. The in-process
counters reset on restart and each replica keeps its own counters. To apply a
quota across replicas, configure the limit at the ingress. [Uvicorn proxy settings](https://uvicorn.dev/settings/#http) · [AWS forwarded headers](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/x-forwarded-headers.html)

Record the last working application version and traffic target before launch.
If chat or the portfolio fails production checks, restore that version or
traffic target and repeat the production checks.
