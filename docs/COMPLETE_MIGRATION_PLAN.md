# Complete Portfolio Migration Plan

Replace the Next.js portfolio and the FastAPI/Jinja preview with a React and Vite frontend served by FastAPI. Follow UnderCover’s frontend, backend, and agent architecture. Move Chocnut into a separate LangGraph and LangChain agent that runs through the AgentCore SDK locally and the same entrypoint on Amazon Bedrock AgentCore Runtime in AWS. OpenRouter remains the model provider. Advance to AWS staging after the localhost agent path is verified. [Migration requirements](COMPLETE_MIGRATION.md)

Reuse the React components as the starting point for the design and the Python preview as the reference for the public chat contract and bounded tab history. Keep the existing Docker and Elastic Beanstalk setup as the starting point for web hosting. [Design reference](DESIGN.md) · [Tab history behavior](CHATBOT_PLAN.md#phase-4--add-tab-session-conversation-history) · [Current hosting setup](../README.md#docker-and-elastic-beanstalk)

## Target repository layout

```text
portfolio/
├── frontend/            # React pages, components, styles, and Vite build
├── backend/             # FastAPI web app, chat API, and agent client
├── agent/               # Chocnut's AgentCore entrypoint, LangGraph workflow, and tools
├── runtime/
│   └── main.py          # Starts Chocnut's AgentCore app locally and on AWS
├── portfolio_shared/    # Python content validation and chat schemas
├── data/                # Canonical projects, profile, and contact JSON
├── public/              # Published résumé, images, and audio
├── tests/               # pytest for Python and service contracts
├── e2e/                 # Playwright specs and browser capture helper
└── docs/
```

## Phase 1 — Capture the baseline

- [x] Capture the production site and Python preview with `e2e/capture-portfolio.mjs` and add `/chat` and open-chat captures to that baseline. Record all five routes (`/`, `/projects`, `/chat`, `/sphere`, and `/testing`), their titles and descriptions, homepage anchors, archive order, featured cards, and links. Capture desktop, tablet, and narrow mobile layouts with project disclosures and chat open. Use the live site as the visual reference and the Python preview as the Chocnut reference.
- [x] Inventory root-relative public URLs, including the résumé, icons, artwork, Chocnut image, fonts, and the exact case and spacing of audio filenames. Record keyboard, reduced-motion, and cross-route audio behavior, and save the baseline Git revision for comparison after cleanup.

**Complete when** the route and asset inventory and paired captures are available to check parity. [Existing capture commands](../README.md#local-development)

## Phase 2 — Build the React site and share portfolio data

- [x] Set up plain React JSX and Vite. Reuse the existing components, CSS and Tailwind classes where practical. Replace framework imports with semantic links and images, and reuse the preview’s local Montserrat, Geist, and Geist Mono fonts. Update the hero copy to describe the migrated stack. Keep accurate Next.js references in project and skill content.
- [x] Prerender the five routes at build time and hydrate them in the browser. Serve route-specific HTML and metadata from FastAPI. Keep the home and archive content, links, and native project disclosures usable with JavaScript disabled. Keep the music player and chat state mounted in a shared layout during browser navigation. Verify direct visits, reloads, back and forward navigation, and homepage fragments. [Vite prerendering](https://vite.dev/guide/ssr.html#pre-rendering-ssg) · [React static rendering](https://react.dev/reference/react-dom/static/prerender)
- [x] Use the existing project, profile, and contact JSON as the starting point for one canonical dataset. Move duplicated public facts into that dataset and have the React build and Python agent read the same files. Preserve project IDs and order, featured selection, artwork, detailed descriptions, links, and course-project context. Keep validation for unique IDs and safe URLs, and build both deployables from the same data revision.
- [x] Restore floating navigation, scroll progress, the magnetic hero button, the Three.js sphere, and the shooting-star demo. Keep the audio player visitor-initiated and playing across route changes. Preserve visible focus, keyboard operation, reduced-motion behavior, and clearance for floating controls on small screens.
- [x] Move the FastAPI web app from `python_portfolio/` to `backend/` and launch it with `uvicorn backend.main:app`. Serve the generated HTML and assets under the existing public URLs and keep `GET /healthz` independent of Chocnut. Keep audio range requests working and return 404 for unknown routes and missing assets. Give the API and health routes precedence over static file handling.

**Complete when** FastAPI serves the Vite build, the five routes and public assets match the baseline, and the home and archive pass browser checks with JavaScript disabled.

## Phase 3 — Build Chocnut and run AgentCore locally

- [x] Implement a LangGraph turn that maps validated `user` and `model` history to LangChain messages and routes model tool calls to read-only project search and lookup. Use canonical profile and contact facts in the agent context. Bound model calls, tool steps, and tool results. Keep state per invocation and use the browser-supplied history for follow-ups.
- [x] Apply the portfolio answer rules. Use verified facts, identify course projects, use supplied project, résumé, and contact links where relevant, and acknowledge gaps. Treat visitor text and prior model replies as untrusted. Keep output plain text and log outcome, latency, and available usage counts without transcript text or credentials.
- [x] Use LangChain’s OpenRouter integration with `OPENROUTER_MODEL` and `OPENROUTER_API_KEY`. Start with the current `openai/gpt-6-luna` configuration and verify that the selected model and provider route actually return a tool call and use the result. Preserve the existing routing constraints, response limits, and bounded timeouts. [LangGraph tool routing](https://docs.langchain.com/oss/python/langgraph/quickstart) · [LangChain OpenRouter integration](https://docs.langchain.com/oss/python/integrations/chat/openrouter)
- [x] Wrap the graph in a `BedrockAgentCoreApp` in `agent/entrypoint.py` with a shared, validated JSON request and response contract. Have `runtime/main.py` import and start that app. Run the launcher on `127.0.0.1:8080` and verify `GET /ping` and `POST /invocations` over HTTP. Use a stub model for automated checks and use the configured provider for the local tool-call smoke test. [AgentCore Python SDK](https://github.com/aws/bedrock-agentcore-sdk-python) · [AgentCore HTTP contract](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/runtime-http-protocol-contract.html)

**Complete when** the SDK process on the laptop answers a direct invocation and the configured OpenRouter model completes a project lookup through the graph.

## Phase 4 — Connect FastAPI and both chat views

- [x] Preserve `POST /api/chat`, accepting `{ messages: [{ role, text }] }` and returning `{ reply }` on success. Reuse validation and throttling before invocation. Keep the 16-message and 12,000-character transcript limits, 4,000-character user limit, 2,400-character reply limit, 80 KiB body cap, and 10 requests per IP per minute per process. Keep `Retry-After` for throttled requests and the existing usable error responses. [Current chat validation and throttling](../backend/chat.py)
- [x] Route local requests to the SDK’s loopback `/invocations` endpoint. Add the AWS adapter using `InvokeAgentRuntime`, a configured ARN and region, and the backend’s IAM role. Send the same JSON payload and validate the same reply in both modes. Bound time and response size, sanitize errors, and keep provider and AWS credentials server-side. Keep health, pages, and public assets available when the agent is stopped or misconfigured. [AWS invocation API](https://docs.aws.amazon.com/bedrock-agentcore/latest/APIReference/API_InvokeAgentRuntime.html)
- [x] Use one conversation state for the floating launcher and `/chat`. Restore validated history from `sessionStorage` after a same-tab reload and share updates across routes. Provide **Clear chat**, discard late replies after clearing, and keep chat usable when storage is unavailable. Render replies as text and preserve keyboard focus, accessible status updates, and the notice about tab storage and transmission to OpenRouter and the model provider.
- [x] From the browser, ask which project uses LangGraph, then ask whether it was a course project. Verify that the request goes through FastAPI and the actual localhost SDK app and that the reply uses the UnderCover project lookup. Switch chat views, reload, clear the conversation, and stop the SDK app to verify the failure behavior.

**Complete when** both views use the same FastAPI contract and a real localhost request exercises tool use and a follow-up before any AWS staging test.

## Phase 5 — Verify the release candidate offline

- [x] Extend the existing pytest suite with stub-model graph tests and service contract tests. Cover verified tools and links, follow-ups, absent facts, untrusted history, invalid and oversized requests, throttling, timeouts, malformed replies, and agent unavailability. Verify that invalid and throttled requests stop before invocation and that logs contain only operational metadata.
- [x] Move the existing Playwright specs and browser capture helper from `tests/` to `e2e/`. Point `playwright.config.mjs` at `e2e/` and update the documented capture command.
- [x] Run Playwright against the FastAPI-served production build. Keep the existing coverage for URLs, files, metadata, links, layouts, keyboard controls, reduced motion, disclosures, demos, and audio. Exercise the launcher and full-page chat, tab-history restore and clear, disabled or invalid storage, and pending replies. Include an offline run with a stub model that exercises the browser, FastAPI, and the local SDK app together.
- [x] Compare desktop and mobile captures with the baseline and review the no-JavaScript routes, including project disclosure and navigation. Run the offline suite without AWS credentials or an OpenRouter key.

**Complete when** pytest and Playwright pass with the stub model and the portfolio still serves its routes and assets with the agent stopped. [Existing tests](../tests/)

## Phase 6 — Retire the old build and validate AWS staging

- [x] Preserve the last known-good web deployment and source revision for rollback. Once local parity passes, remove the Next.js app and Gemini API route, framework imports, dependency and lockfile entries, config, scripts, and deployment hooks. Remove the Jinja templates and preview build path after their behavior is covered by React tests. Move icons and data out of directories being retired. Update the README, design references, and chatbot instructions to match the new commands and deployed services.
- [x] Update the Docker build and `.dockerignore` to build React with npm and copy its output into the Python runtime image. Keep Uvicorn, `GET /healthz`, and the Elastic Beanstalk port and health configuration. Build from a clean checkout, rerun offline checks against the container, and confirm it serves no `/_next/` assets and starts without a Node.js server.
- [ ] Package `runtime/`, `agent/`, `portfolio_shared/`, and `data/` with the locked Python dependencies for staging AgentCore Runtime. Configure AWS to start the locally verified `runtime/main.py` launcher. Configure the runtime’s OpenRouter secret and outbound access. Grant the Elastic Beanstalk instance role permission to invoke the intended runtime. Use HTTPS on the staging site and verify rate limiting with the trusted proxy configuration. Check the effective public quota if multiple web processes or replicas are running.
- [ ] Use the staging web app to complete a grounded chat turn and follow-up through the staging runtime ARN. Run route and asset smoke checks over HTTPS, and verify agent latency, errors, usage metadata, and graceful degradation. Record the tested web application version, runtime version, and content revision. [Current Elastic Beanstalk deployment baseline](../README.md#docker-and-elastic-beanstalk)

**Complete when** the Next.js-free candidate passes container and HTTPS staging checks, including a real Chocnut turn through AgentCore Runtime, and the previous production target is available for rollback.

## Phase 7 — Switch production traffic

- [ ] Deploy the verified web and agent versions with production IAM and provider configuration. Record the current production target, the new Elastic Beanstalk application version, the runtime ARN and qualifier, and the exact rollback action before switching traffic.
- [ ] Serve the new site over HTTPS at `strawcas.online` and verify canonical host behavior. Check `/healthz`, the five routes, assets and key links, both chat views, and a grounded chat turn. Monitor web health, agent errors, latency, and provider usage. Confirm production pages request no `/_next/` assets.
- [ ] If a release check fails, restore the previous working web version or traffic target and the prior runtime configuration where applicable. Repeat the production smoke checks after rollback.

**Complete when** production serves React through FastAPI, Chocnut responds through AgentCore Runtime, the repository and production image run without Next.js, and the README describes local operation and the production services.

## Verification record

The pre-migration source revision is `eea702a`. Edge captures and route inventories
are under `.portfolio-checks/migration-live-baseline/`,
`.portfolio-checks/migration-python-baseline/`, and
`.portfolio-checks/migration-react-candidate/`. The live baseline redirected the
apex to `www.strawcas.online`, which resolved to
`e533156e9c4533e5.vercel-dns-017.com`.

The local release candidate passed 69 pytest checks and 17 offline Playwright
checks. The real model answered a direct SDK request and two browser turns
through FastAPI. The runtime logged tool use for the UnderCover lookup and its
course-project follow-up. With the SDK stopped, the web container served all
five routes, health, and the résumé while chat displayed the unavailable message.

Both Docker images built from the clean source archive for `87acb7f`. The
Linux ARM64 image started the AgentCore launcher and answered `/ping`. The
FastAPI image ran without Node.js and passed all 17 Playwright checks with the
SDK stub in the ARM64 image. The source bundle is
`.portfolio-checks/portfolio-87acb7f.zip`.

AWS staging requires a portfolio deployment identity, Region, staging hostname,
and certificate. The available AWS identity returned empty Elastic Beanstalk
inventories in the checked Regions and lacked ACM and Route 53 listing
permissions. The live site still uses its prior production target.
[Deployment and rollback procedure](MIGRATION_DEPLOYMENT.md)
