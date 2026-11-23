# Chocnut agent development plan

Chocnut is Joseph's portfolio agent. The next release will use GPT Luna through OpenRouter to answer questions about Joseph's projects, skills, and experience. The agent will ground replies in the verified portfolio profile and use recent conversation history that survives reloads in the same browser tab. Check each item when its acceptance criteria are verified. The checked baseline items describe behavior present in the Next.js source. [Chatbot requirements](CHATBOT.md) · [Python migration cutover](CONVERT_PYTHON_PLAN.md#phase-7--switch-production-traffic-and-retire-nextjs)

## Phase 1 — Record the existing chatbot

- [x] Identify the floating launcher and chat panel in the shared Next.js layout and the standalone `/chat` page. [Shared layout](../src/app/layout.js) · [Standalone page](../src/app/chat/page.jsx)
- [x] Record the current browser contract. Both chat surfaces send recent `{ role, text }` messages to `POST /api/chat` and read a `{ reply }` response. [Launcher](../src/_components/Chatbot.jsx) · [Chat route](../src/app/api/chat/route.js)
- [x] Record the existing provider and limits. The route uses Gemini with a server-side key and checks for 1–20 messages, `user` or `model` roles, and text up to 4,000 characters per message. Each browser surface sends up to 19 messages. [Chat route](../src/app/api/chat/route.js)
- [x] Record the current memory and profile sources. The transcript lives in React state and resets on reload. The system instruction uses a structured profile and imports portfolio project and contact data. [Launcher](../src/_components/Chatbot.jsx) · [Portfolio profile](../src/_data/chatbot-profile.js)

**Complete when** the existing chat surfaces, browser contract, provider, limits, and profile sources are recorded.

## Phase 2 — Confirm release decisions

- [ ] Decide where Chocnut will run for this release. Record how the launcher, `/chat`, and `POST /api/chat` will be handled before the Python cutover. [Python migration cutover](CONVERT_PYTHON_PLAN.md#phase-7--switch-production-traffic-and-retire-nextjs)
- [ ] Confirm the first release's tab-session behavior and approve the visitor notice. The proposed default is `sessionStorage` with a visible **Clear chat** action and a notice covering tab storage and provider transmission.
- [ ] Record caps for retained and transmitted history, per-message length, and total request and reply size. Define how to drop the oldest turns while retaining the newest question.
- [ ] Record the hosting limits for per-IP requests and account spend. Confirm the fallback policy and the visitor-facing message when GPT Luna is unavailable.

**Complete when** the release runtime, memory behavior, privacy notice, limits, and fallback policy are recorded.

## Phase 3 — Connect the agent to GPT Luna

- [ ] Verify GPT Luna's exact OpenRouter model ID, availability, pricing, and supported request options. The requirements list `openai/gpt-6-luna` as the ID to verify. [Provider and model target](CHATBOT.md#provider-and-model-target)
- [ ] Set the server-only `OPENROUTER_MODEL` to the verified GPT Luna ID and configure `OPENROUTER_API_KEY` on the server. Send requests to OpenRouter's chat completions endpoint with the verified profile instruction separate from the visitor transcript.
- [ ] Translate the browser's `model` role to OpenRouter's `assistant` role. Preserve the `POST /api/chat` request and `{ reply }` response contract across both chat surfaces and update provider-specific labels.
- [ ] Apply a request timeout and the agreed fallback policy. Handle missing configuration, timeouts, provider rate limits, malformed replies, and empty replies with a short message that keeps provider details and credentials private.

**Complete when** Chocnut returns a valid reply from GPT Luna through OpenRouter and each failure path has a predictable visitor-facing result.

## Phase 4 — Add tab-session conversation history

- [ ] Save the transcript in `sessionStorage` and restore validated messages after a same-tab reload. Start a fresh chat when stored data is missing, invalid, outdated, or unavailable.
- [ ] Add a keyboard-accessible **Clear chat** action that clears storage and visible state. Cancel or discard any pending reply after clearing.
- [ ] Bound the stored and transmitted history using the agreed limits. Drop older turns as needed and keep the newest question in the next request.
- [ ] Show the approved privacy notice beside the chat. Explain tab-scoped storage, transmission to OpenRouter and the selected model provider, and how to clear the transcript. Ask visitors to keep sensitive details out of chat.

**Complete when** a reload restores valid history in the same tab, clearing the chat removes it, and unavailable storage leaves chat usable.

## Phase 5 — Apply accuracy, privacy, and abuse controls

- [ ] Ground answers in the structured portfolio profile. Preserve course-project labels, distinguish recent learning from demonstrated experience, and direct visitors to supplied links when relevant. Ask Chocnut to acknowledge gaps in the profile.
- [ ] Treat visitor messages and restored transcripts as untrusted data. Keep system instructions on the server, validate roles and message shape, and enforce request and response limits before content reaches its next destination.
- [ ] Render replies as plain text and keep Chocnut's capabilities limited to answering portfolio questions. Verify the prompt describes those capabilities accurately.
- [ ] Apply the agreed per-IP rate limit before contacting OpenRouter. Keep prompts, replies, and credentials out of routine logs. Record sanitized error and usage metadata for operations.

**Complete when** invalid requests stop before the provider call, replies render safely, and the app enforces the agreed limits.

## Phase 6 — Verify the release candidate

- [ ] Test the launcher and `/chat` on desktop and mobile. Check opening and closing, keyboard focus, loading and error states, and the browser contract.
- [ ] Test same-tab reload, invalid or disabled storage, **Clear chat** during an active request, and history trimming. Verify that a cleared transcript stays empty after reload.
- [ ] Use mock provider responses to test invalid roles, oversized requests, throttling, timeouts, empty replies, and provider errors. Confirm the response and logs exclude provider secrets and visitor chat text.
- [ ] Test representative portfolio questions and follow-ups that depend on recent conversation context. Include questions the profile cannot answer and visitor text that tries to override the profile. Compare replies and links with the verified portfolio data.

**Complete when** the browser and server checks pass and sample replies reflect the verified profile.

## Phase 7 — Stage and release

- [ ] Configure GPT Luna and server credentials in the chosen staging environment. Confirm provider routing, privacy and retention settings, and account spending limits before sending visitor traffic.
- [ ] Smoke-test chat on staging with GPT Luna. Verify the privacy notice, bounded history, error handling, and sanitized logs. Record the previous working deployment and rollback steps.
- [ ] Release after staging passes. Smoke-test chat in production, check errors and provider spend, and restore the previous deployment if the release checks fail.
- [ ] Update `CHATBOT.md` with the shipped runtime, provider, memory behavior, and limits. Keep portfolio skills, project data, and sample questions aligned with the verified profile. [Profile maintenance](CHATBOT.md#profile-maintenance)

**Complete when** the production smoke test passes and the chatbot guide reflects the released behavior.
