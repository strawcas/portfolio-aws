# Portfolio deployment

The Lambda website serves the four prerendered React pages, public files, and
`POST /api/chat` through FastAPI. Chocnut runs separately on AgentCore Runtime
on port 8080. Both ZIPs use the same Git revision so the catalog and profile agree.

## Chat contract

Both runtimes accept `{"messages":[{"role":"user","text":"Which project uses LangGraph?"}]}`
and return `{"reply":"…"}`. Earlier entries may have the role `model`. The latest
message must be from the visitor. A turn carries up to 16 messages, 12,000
characters total, 4,000 characters per visitor message, and 2,400 characters per
reply. The web server caps the JSON body at 80 KiB and allows 10 requests per IP
per minute. Lambda instances share this count in DynamoDB. Local development
uses a process-local count. Throttled replies include `Retry-After`.

The local and AWS agents use TypeSafe Jev 1.14 (`typesafe/jev-1.14-20261014`)
through OpenRouter's Decisions API for one relevance check per validated turn.
A rejected turn returns a fixed redirect or clarification as a normal `200`
reply before the answer workflow. Allowed turns use the existing two read-only
project tools, up to two tool rounds and three answer model calls. Jev and the
answer workflow share a 20-second turn budget. `OPENROUTER_MODEL` configures
the answer model and defaults to `openai/gpt-6-luna`.
FastAPI gives AgentCore up to 25 seconds and sends its existing unavailable
response when the judge or answer fails, the reply is invalid, or the runtime
is unreachable. Page, asset, and health routes are independent of chat.

## Build the release candidate

```bash
git rev-parse HEAD
npm ci
uv sync --locked --extra agent
npm run build
uv run --locked --extra agent python -m pytest
npm run test:browser
docker build -t portfolio-web:local .
docker build -f runtime/Dockerfile -t portfolio-agent:local .
```

Start the local web image and run Playwright with its origin in
`PORTFOLIO_BASE_URL`. To check both services in Docker with the stub, start the
agent image in the web container's network namespace. From the repository root
in Bash, run the following in separate terminals.

```bash
docker run --rm --name portfolio-web -p 127.0.0.1:8000:8000 portfolio-web:local
docker run --rm --network container:portfolio-web \
  --mount "type=bind,source=$(pwd)/tests,target=/app/tests,readonly" \
  portfolio-agent:local python -m uvicorn tests.stub_runtime:app --host 127.0.0.1 --port 8080
PORTFOLIO_BASE_URL=http://127.0.0.1:8000 PORTFOLIO_CHAT_SMOKE=1 npm run test:browser
```

## Release to AWS staging

Follow the AWS deployment notebook to build the React site and use uv to install
the locked Linux wheels for both ZIPs. The website uses x86-64 and Chocnut uses
ARM64. boto3 uploads the packages to a private S3 bucket using keys that include
the ZIP's SHA-256 hash. [AWS deployment notebook](../labs/aws_deploymentv2.ipynb)

The notebook deploys the Lambda website and its public HTTPS URL first. It then
reuses the OpenRouter secret or creates it in Secrets Manager from the local
`OPENROUTER_API_KEY`, publishes the AgentCore V2 runtime, and points the named
staging endpoint at the released version. The final stack update grants Lambda
permission to invoke that runtime and endpoint. The stack uses an on-demand
DynamoDB table for chat limits. Mangum routes Lambda function URL requests to
FastAPI. [CloudFormation template](../deploy/web-lambda.json)
[AgentCore Python ZIP deployment](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/runtime-get-started-code-deploy-python.html) · [Lambda ZIP deployment](https://docs.aws.amazon.com/lambda/latest/dg/python-package.html)

Use the public HTTPS function URL from the stack output to test the site. Media
responses must fit within Lambda's buffered response limit, including base64
encoding for binary files. Adding a larger asset may require a separate asset
origin or response streaming. [Lambda payload limits](https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html)

```bash
PORTFOLIO_BASE_URL="$STAGING_ORIGIN" PORTFOLIO_CHAT_SMOKE=1 npm run test:browser
```

Verify the UnderCover tool lookup and course-project follow-up in the AgentCore
logs. Check latency, HTTP errors, tool counts, and token usage without recording
visitor transcripts. Check that pages and health still work when chat cannot be
reached. Keep the notebook's release and rollback records in
`.portfolio-checks/` and keep the referenced ZIPs in S3.

## Switch traffic and roll back

Record the current production DNS target and deployment, including the
`www` redirect and what must be restored if the release fails. Keep the previous
deployment available until the new site passes production checks. Production
needs its own stack, runtime endpoint, and domain routing. For a custom
hostname, configure CloudFront in front of the production Lambda with a
certificate for the hostname and verify that the application receives an
authoritative viewer address for its chat quota before switching traffic.
[CloudFront with a Lambda origin](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-lambda.html)

Run the staging checks again against the canonical production HTTPS origin.
Check `/healthz`, all five routes, the résumé and media links, audio range
requests, both chat views, and a grounded tool lookup. Monitor web health,
Chocnut errors and latency, and provider usage. Check that rendered pages make
no `/_next/` requests.

If staging fails after an update, restore the prior CloudFormation template
and package parameters and the prior AgentCore endpoint version using the
notebook's rollback record. If production fails after a DNS cutover, restore
the recorded DNS target and verify the restored site over HTTPS.
