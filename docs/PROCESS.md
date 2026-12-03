# Process

Use this workflow to turn a feature spec into a plan you can implement and verify.
Start with the repository guidance, the setup instructions, and the current
application code. [Agent instructions](../AGENTS.md) · [Local development](../README.md#local-development) · [Tech stack](TECH_STACK.md)

## Planning

When asked to plan a spec, write or update `docs/<FEATURE>_PLAN.md` using the
feature's name in uppercase with underscores, as in `CHATBOT_PLAN.md`. If the
request names an existing plan or a destination, use that path. Stop after
writing the plan and wait for an implementation request.

1. Link to the spec. Summarize the outcome, the scope, and any existing behavior
   the spec says to preserve. Record assumptions and open questions that affect
   the design or what counts as done.
2. Inspect the current implementation and tests. Describe the proposed design
   before listing phases. Identify the affected modules, their responsibilities,
   and the data or API contracts between them. For Chocnut changes, describe
   agent instructions in terms of the answer or behavior they should produce.
3. Split the work into phases that build on each other. Give each phase a concrete
   deliverable and identify anything it depends on. One phase is enough for a
   small change.
4. Write success criteria as unchecked boxes. Specify the action, expected result,
   and how to verify it. Name the test, command, API response, or browser route
   and viewport as applicable. Include a failure case when the change affects how
   visitors recover from errors. For example, a project catalog spec might use
   this criterion.

    - [ ] After `npm run build`, open `/` and `/projects` through FastAPI. Confirm
          that the new project appears in catalog order on `/projects` and appears on
          `/` if it is among the first three featured entries.

For plans that include a release, add staging checks and define the rollback
trigger and the version or target to restore. [AWS deployment and rollback](MIGRATION_DEPLOYMENT.md)

## Implementing

When asked to implement a plan, work through its phases in order.

1. Build the phase using the existing application entry points and shared data.
   Extend tests when the spec calls for them or when existing coverage would miss
   a regression introduced by the change.
2. Run each phase's acceptance checks. Fix failures introduced by the change and
   rerun the relevant checks.
3. Review the phase diff against the spec and acceptance criteria. Check module
   boundaries, shared data, compatibility with existing routes and payloads, and
   error behavior wherever the change affects them. Fix issues found in review.
4. Tick off verified criteria and record commands, results, and any blocked
   checks in the plan. Leave blocked criteria unchecked and describe the evidence
   still needed.
5. Use descriptive Git commit messages for completed work. Include only the
   files that belong to the change.

After the last phase, review the full diff against the spec, run the applicable
checks below, and report the outcome and any outstanding verification.

## Verification

Run commands from the repository root. Use Python 3.12 with uv and Node.js 24
with npm. Run `npm ci` to install JavaScript dependencies and `npm run dev` to
start Vite, FastAPI, and Chocnut locally. [Local development](../README.md#local-development)

| Area                                         | Check                                                                                                                               |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| JavaScript lint                              | `npm run lint`                                                                                                                      |
| Prerendered site                             | `npm run build`                                                                                                                     |
| FastAPI, Lambda handler, and agent contracts | `uv run --locked --extra agent python -m pytest` after building                                                                     |
| Browser flows through FastAPI                | `npm run test:browser` after building. Install Chromium with `npx playwright install chromium` if needed.                           |
| Visual and interaction changes               | Inspect the affected pages at desktop and mobile widths. Check keyboard interaction and reduced motion where the feature uses them. |
| Markdown-only changes                        | Review the rendered Markdown, relative links, documented commands, and diff.                                                        |

For local browser checks, leave `PORTFOLIO_BASE_URL` unset so Playwright starts
FastAPI and the stub agent on loopback. Use stub models for automated agent
checks. When the spec calls for live verification, use the README for local
model checks and the deployment guide for AWS checks. Record the target,
revision, and observed result.
[Playwright configuration](../playwright.config.mjs) · [Local model setup](../README.md#run-chocnut-locally) · [AWS verification](MIGRATION_DEPLOYMENT.md)
