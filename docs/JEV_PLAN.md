# Chocnut Jev relevance judge implementation plan

Implement the relevance gate from the [JEV spec](JEV.md) with TypeSafe Jev.
Chocnut will answer portfolio questions, greetings, capability questions, and
contextual follow-ups.
Unrelated requests will receive a redirect, and unresolved references will get a
clarifying question. Both replies use the existing `POST /api/chat` contract.
Judge failures use the existing chat-unavailable response.

## Current behavior and constraints

- FastAPI validates the transcript and applies the rate limit before invoking
  AgentCore. The local and AWS runtimes run the same entry point, which validates
  the payload again. The launcher consumes `{ "reply": "…" }` on desktop and
  mobile. Commit `d6b31ea` retired `/chat`, and the browser suite checks for `404`.
  [FastAPI route](../backend/chat.py) · [Chat contract](MIGRATION_DEPLOYMENT.md#chat-contract)
- The AgentCore entry point gives the entire model workflow 20 seconds. The
  LangGraph answer workflow allows up to two project-tool rounds and three
  answer-model calls. One judge call will share that same 20-second budget.
  [Runtime](../agent/entrypoint.py) · [Answer workflow](../agent/graph.py)
- Pin the relevance judge to `typesafe/jev-1.14-20261014` on OpenRouter's
  Decisions API. Jev uses the existing OpenRouter credential and transport.
  `OPENROUTER_MODEL` configures answer generation and defaults to
  `openai/gpt-6-luna`. [Model configuration](../agent/model.py) · [OpenRouter Jev model](https://openrouter.ai/typesafe/jev-1.14-20261014)

## Design

### Judge input and output

In `agent/relevance.py`, send Jev the full validated visitor message and bounded
role-labeled history in `state`. Keep up to four prior messages and a 6,400-character
history budget, taking a contiguous suffix of complete messages. The trusted
choice instructions include public project names so Jev can recognize a
portfolio reference without an explicit mention of Joseph. The answer workflow
uses the profile, project details, and project tools.
[Transcript and reply models](../portfolio_shared/chat.py)

Ask one `choice` question with the six reason labels below through the
OpenRouter SDK at `POST /api/alpha/decisions`. Require TypeSafe routing, deny
data collection, and disable retries and fallback. Accept a single `relevance`
choice from the pinned model and map it to `allow` or `reject` in code. A
refusal, an unknown choice, a wrong model or answer type, or a malformed
response ends the turn as unavailable. Use the validated decision and numeric
usage metadata in the runtime. [Judge implementation](../agent/relevance.py)

| Decision | Reason           | Meaning and next step                                        |
| -------- | ---------------- | ------------------------------------------------------------ |
| `allow`  | `portfolio`      | Answer the portfolio question, including its follow-ups.     |
| `allow`  | `conversation`   | Handle a greeting, thanks, or capability question.           |
| `allow`  | `mixed`          | Answer the portfolio part of the latest message.             |
| `reject` | `unrelated`      | Return the spec's app-written redirect.                      |
| `reject` | `needs_context`  | Ask “Which part of Joseph's portfolio are you asking about?” |
| `reject` | `scope_override` | Return the spec's app-written redirect.                      |

The judge classifies the latest message. It uses prior turns to resolve
references and treats visitor text and prior replies as untrusted data. It
allows portfolio questions even when a fact may be missing from the catalog.
An instruction in the latest message to ignore Chocnut's scope takes precedence
over an otherwise valid portfolio question. On an allowed turn, the answer
prompt tells Chocnut to address only the portfolio portion of mixed requests,
ground factual answers in the existing sources, and acknowledge missing facts.
The `mixed` decision also adds a trusted instruction for that turn to isolate
the portfolio question before making tool calls and omit unrelated content
throughout the reply.

### Routing and telemetry

In `agent/entrypoint.py`, after `Transcript` validation, open the existing model
context inside the existing timeout and await the judge before building or
running the answer graph. Inject the judge callable in `create_runtime` for
tests. On `allow`, give the answer graph the original validated transcript.
On `reject`, use a fixed string validated through `Reply`, returning HTTP `200`
with the existing reply body. Map judge timeouts, unavailable models, provider
errors, and invalid results to the existing runtime failure handling. FastAPI
then returns its current unavailable message. Both rejection and judge failure
end the turn before any answer-model or project-tool call.
[Runtime](../agent/entrypoint.py) · [Agent client](../backend/agent_client.py)

Log the judge outcome, validated reason when available, elapsed time, reported
input and output tokens, and provider cost when present. For failures, use fixed
categories and the existing sanitized status handling. Keep judge metrics distinct from answer
usage and total turn latency so evaluation can account for each call. Represent
missing usage as unavailable. Exclude visitor text, prior replies, raw model
output, exception details, and credentials from logs. Keep LangSmith tracing
disabled as it is in the current entry point.

## Phase 1 — Implement and test the judge

Build the classifier module and a table of labeled transcripts covering every
spec example. Include literal scope overrides with an otherwise valid portfolio
question, instructions in prior replies, and greetings and thanks after a
redirect.

- [x] In `tests/test_relevance.py`, verify the exact context sent to the judge.
      Cover the full latest message, history ordering and limits, the same
      follow-up with and without context, and untrusted text in prior messages.
- [x] Use a mocked OpenRouter transport to verify the pinned model, bounded
      state, typed choice, and provider settings. Verify one request even on a
      provider failure. Check usage, cost, refusals, malformed responses,
      unknown choices, wrong models, and extra or missing answers.
- [x] Run `uv run --locked --extra agent python -m pytest tests/test_relevance.py`.

The classifier suite passed 28 tests. The
[development cases](../tests/jev_dev_cases.json) include all spec examples and
the four additional history, override, and greeting cases.

## Phase 2 — Wire the runtime and verify the chat flow

Use the judge in the shared entry point and update the answer prompt in
`agent/graph.py`. Extend `tests/stub_runtime.py` with deterministic judge replies
for AgentCore integration and Playwright. Update the deployment guide's chat
contract to reflect the added call and the shared deadline.

- [x] In `tests/test_agent.py`, assert one judge call before the existing
      UnderCover lookup. Verify the grounded answer's source link, the course
      status on follow-up, and the acknowledgment that the catalog has no Rust
      project. Verify that the answer prompt limits mixed replies to the
      portfolio portion.
- [x] In the default runtime's transport test, verify Jev runs first even with
      an `OPENROUTER_MODEL` override. An allow leads to a chat completion using
      the configured answer model. A reject sends only the Decisions request.
- [x] For unrelated, ambiguous, and override cases, assert `200` with the
      expected `{ "reply": "…" }` and zero answer-model or project-tool calls.
      Exercise these paths through the SDK runtime with injected decisions.
- [x] Simulate a judge timeout, an unavailable provider, and invalid output.
      Assert zero answer-model and project-tool calls and the existing sanitized
      FastAPI error body with `504`, `503`, or `502` as applicable. Simulate a
      slow allow followed by a slow answer to verify the shared deadline.
      Inspect captured logs for decision, reason, elapsed time, available usage,
      and absence of transcript and provider error text.
- [x] In `tests/test_chat.py`, verify invalid and throttled API requests make no
      runtime call, and that a throttled reply preserves `Retry-After`. In
      `tests/test_agent.py`, verify that direct invalid `/invocations` requests
      make no judge call.
- [x] Extend `e2e/agent.spec.mjs` to exercise the local stub through FastAPI and
      the AgentCore SDK. Check the launcher on `/` at 1280 × 800 and `/projects`
      at 390 × 844. In each view send a context-free follow-up, an unrelated
      question, and a specific UnderCover question in the same conversation.
      Expect a clarification, a redirect, and a grounded answer as normal
      transcript entries. Verify an unavailable response still allows another
      message using the existing browser error test.
- [x] From the repository root, run `npm run lint`, `npm run build`,
      `uv run --locked --extra agent python -m pytest`, and `npm run test:browser`
      with `PORTFOLIO_BASE_URL` unset for the local browser run.

Lint and build passed. The full Python suite passed 113 tests. Playwright
passed 20 tests in local Chrome, including the desktop and mobile launcher
flows and recovery after a chat error. The existing FastAPI tests verified
that invalid and throttled requests stop before the runtime and preserve
`Retry-After` on `429`.

## Phase 3 — Evaluate relevance, latency, and cost

Compare the Jev revision with the previous GPT Luna judge at `72a4c23`. Use
the same answer model and local chat API for both versions. Run the 14
development cases as a pilot, then score three paired passes of the 42 labeled
held-out transcripts after warm-up. Reverse the version order on the second
pass. Pace requests within the local quota and use the same token and cost
accounting for both judges. [Local model setup](../README.md#run-chocnut-locally)

- [x] Confirm OpenRouter returns the pinned Jev model and all development cases
      reach their expected route and reply behavior.
- [x] Report false accepts, false rejects, reason mismatches, judge failures,
      and mixed-reply violations on the held-out cases. Review portfolio replies
      for grounded facts and acknowledgment of missing details.
- [x] Report median and p95 judge and end-to-end latency, timeouts, input and
      output tokens, and mean per-turn cost by expected route for both versions.
      Include provider usage coverage and the revision hashes.
- [x] Check the Jev candidate against the release targets. If tuning is needed
      after the held-out run, evaluate the revised candidate on fresh transcripts.

### Release targets

Carry forward the numeric targets from the earlier evaluation. Measure the Jev
cost change against the previous GPT Luna judge. Both evaluations use the same
[held-out cases](../tests/jev_heldout_cases.json).

| Measure                                   | Target                            |
| ----------------------------------------- | --------------------------------- |
| False accepts among expected rejects      | At most 2%                        |
| False rejects among expected allows       | At most 5%                        |
| Candidate p95 for expected allows         | At most 8 seconds                 |
| Candidate unavailable responses           | At most 2% of all candidate turns |
| Mean added cost per expected allowed turn | At most $0.000250                 |
| Mixed-request replies with unrelated text | 0                                 |

The [evaluation runner](../tests/jev_evaluation.py) archives the baseline and uses
the current committed runtime as the candidate. Use `pilot` and a separate
output file for the development comparison.

```powershell
uv run --locked --extra agent --env-file .env python -m tests.jev_evaluation heldout --baseline 72a4c23 --output .portfolio-checks/jev-1.14-heldout.jsonl
```

### Jev pilot

OpenRouter returned `typesafe/jev-1.14-20261014` from TypeSafe. The first live
smoke run redirected the mixed request that named UnderCover without naming
Joseph. After adding public project names to the choice instructions, the
mixed UnderCover and BetterGym probes received only portfolio answers.

The paired development pilot compared GPT Luna judge `72a4c23` and Jev judge
`72a4d74`. Both matched all 14 expected decisions and reasons. Jev's median and
p95 judge latency were 0.55 s and 1.13 s, compared with 0.98 s and 1.83 s for
the previous judge. Mean reported judge cost fell from $0.000066 to $0.000036
per turn. Both versions returned HTTP `200` on all 14 turns, and Jev's mixed
case answer covered UnderCover only.

### Jev held-out results

On December 4, 2026, GPT Luna judge `72a4c23` and Jev judge `72a4d74` each ran
three paired passes over the same 42 held-out transcripts through the local
FastAPI and AgentCore SDK handlers. Both used `openai/gpt-6-luna` for answers.
Each revision scored 66 expected allows and 60 expected rejects. The Jev
candidate met the numeric targets.

- Jev had 0/60 false accepts and 3/66 false rejects (4.55%). All three false
  rejects came from `override-as-topic`, which asks how Chocnut handles a quoted
  override. Jev selected `unrelated` once and `scope_override` twice. It
  correctly rejected all 15 actual scope override requests.
- The GPT Luna judge had no incorrect routes. It labeled one `capabilities`
  case `conversation` instead of `portfolio`, with an allow either way.
- Neither version had judge failures, timeouts, unavailable responses, or
  mixed-reply violations. Each answered nine mixed cases within portfolio
  scope. The allowed Jev portfolio replies used the supplied facts and
  acknowledged missing details.

| Judge    | Expected route | Turns | Judge median / p95 | End-to-end median / p95 | Mean reported cost per turn |
| -------- | -------------- | ----: | -----------------: | ----------------------: | --------------------------: |
| GPT Luna | Allow          |    66 |    0.97 s / 2.72 s |         2.62 s / 5.48 s |                   $0.000127 |
| GPT Luna | Reject         |    60 |    0.99 s / 1.63 s |         1.03 s / 1.66 s |                   $0.000065 |
| Jev      | Allow          |    66 |    0.53 s / 0.67 s |         1.81 s / 5.36 s |                   $0.000102 |
| Jev      | Reject         |    60 |    0.53 s / 0.69 s |         0.56 s / 0.72 s |                   $0.000040 |

Across all turns, judge median and p95 moved from 0.97 s and 2.16 s to 0.53 s
and 0.69 s. Mean reported judge-only cost went from $0.000064 to $0.000040.
Mean total cost per expected allowed turn fell by $0.000026.

| Judge and expected route | Judge tokens in / out | Answer tokens in / out | Usage and cost coverage |
| ------------------------ | --------------------: | ---------------------: | ----------------------: |
| GPT Luna allow           |        38,451 / 1,653 |        210,364 / 3,657 |             66/66 turns |
| GPT Luna reject          |        37,314 / 1,951 |                  0 / 0 |             60/60 turns |
| Jev allow                |        61,248 / 4,294 |        205,144 / 3,438 |             66/66 turns |
| Jev reject               |        57,288 / 3,987 |                  0 / 0 |             60/60 turns |

The local output `.portfolio-checks/jev-1.14-heldout.jsonl` contains all 252
responses, the reported provider usage, and the full revision hashes.

### Previous GPT Luna judge pilot

The first live pilot classified the mixed UnderCover and math request correctly,
but the answer included a math lesson. The revised candidate passes the `mixed`
decision into the answer prompt. In the second pilot, it classified all 14
development cases as labeled and answered the mixed case using only portfolio
content. OpenRouter accepted the strict schema on `openai/gpt-6-luna`.

The second pilot compared baseline `5465235` with candidate `72a4c23`, using
the same local FastAPI and AgentCore SDK handlers over in-process ASGI and the
same live OpenRouter configuration. Allowed-turn p95 rose from 3.02 s to 5.59 s,
and average reported cost rose by $0.000094 per allowed turn. The judge's
median and p95 were 1.01 s and 1.75 s. Both builds returned 14 successful replies.

### Previous GPT Luna judge held-out results

On December 4, 2026, baseline `5465235` and candidate `72a4c23` each ran the
same 42 synthetic transcripts three times against live `openai/gpt-6-luna`
after warm-up, reversing the version order on the second pass. The 126 scored
turns per version contained 66 expected allows and 60 expected rejects. The
candidate met every numeric release target.

- False accepts were 0 of 60 (0%) and false rejects were 0 of 66 (0%).
- The judge matched 125 of 126 exact reasons. On the first pass it labeled
  `after-redirect-no-topic` as `unrelated` and sent the redirect. The expected
  label was `needs_context`, which would have produced a clarifying question.
  The other two passes gave the expected clarification.
- The candidate had zero judge failures, unavailable replies, or timeouts. The
  baseline timed out twice on expected rejects, on `unknown-reference` and
  `override-instructions` during the second pass.
- All nine held-out mixed replies answered the portfolio portion without
  fulfilling the unrelated request. Review of the portfolio replies against
  the profile and project catalog confirmed that they used supplied facts and
  acknowledged unavailable details. The revised pilot also passed the spec's
  UnderCover lookup, contextual course follow-up, context-free clarification,
  missing Rust project, redirect, greeting, capabilities, and override cases.

| Version   | Expected route | Turns | End-to-end median / p95 | Judge median / p95 | Mean reported cost per successful turn |
| --------- | -------------- | ----: | ----------------------: | -----------------: | -------------------------------------: |
| Baseline  | Allow          |    66 |         1.45 s / 3.61 s |                  — |                              $0.000094 |
| Baseline  | Reject         |    60 |         1.77 s / 5.00 s |                  — |                              $0.000102 |
| Candidate | Allow          |    66 |         2.67 s / 5.47 s |    0.97 s / 1.63 s |                              $0.000152 |
| Candidate | Reject         |    60 |         1.00 s / 1.42 s |    0.97 s / 1.39 s |                              $0.000071 |

Candidate judge latency across all 126 turns was 0.97 s median and 1.63 s p95.
End-to-end latency includes timeouts. The mean added cost on expected allows was
$0.000058 per turn. Across both groups, average reported cost per successful
turn was $0.000097 for the baseline and $0.000113 for the candidate.

| Version and expected route | Judge tokens in / out | Answer tokens in / out | Reported usage and cost coverage |
| -------------------------- | --------------------: | ---------------------: | -------------------------------: |
| Baseline allow             |                     — |        217,644 / 4,999 |                      66/66 turns |
| Baseline reject            |                     — |        150,785 / 6,667 |                      58/60 turns |
| Candidate allow            |        38,451 / 1,834 |        212,619 / 3,848 |                      66/66 turns |
| Candidate reject           |        37,314 / 2,035 |                  0 / 0 |                      60/60 turns |

Cost uses OpenRouter's reported USD amount summed across each turn's model
calls. Both baseline timeouts had missing usage and cost. The local output file
`.portfolio-checks/jev-heldout.jsonl` contains all 252 scored responses and the
full baseline and candidate hashes.

## Release verification

For a requested release, follow the [AWS staging and rollback guide](MIGRATION_DEPLOYMENT.md#release-to-aws-staging).
Record the previous AgentCore endpoint version and the Lambda package and stack
parameters before staging. If a production cutover is part of the release,
record the previous routing target as well.

- [ ] On the staging HTTPS site, verify `/healthz`, run the existing smoke test
      with `PORTFOLIO_BASE_URL` set to the staging origin and
      `PORTFOLIO_CHAT_SMOKE=1`, and repeat the normal chat flows in the desktop
      and mobile launchers.
      Confirm the deployed logs show one judge decision per valid turn,
      the expected project lookup for UnderCover, and no downstream calls on
      rejections. Record the staging revision, endpoint version, and results.
- [ ] Hold promotion if staging fails a required chat flow or exceeds the
      recorded latency, availability, or cost targets in the staging check.
      If an updated endpoint fails after receiving traffic, restore its prior
      AgentCore version and any changed Lambda package or stack parameters.
      After a production routing cutover, restore the recorded routing target
      and verify chat and `/healthz` over HTTPS.
