# Portfolio deployment

The web image serves the five prerendered React pages, public files, and
`POST /api/chat` through FastAPI on port 8000. Chocnut runs in a separate
AgentCore image on port 8080. Build both images from the same Git revision
so the project catalog and profile agree.

## Chat contract

Both runtimes accept `{"messages":[{"role":"user","text":"Which project uses LangGraph?"}]}`
and return `{"reply":"…"}`. Earlier entries may have the role `model`. The latest
message must be from the visitor. A turn carries up to 16 messages, 12,000
characters total, 4,000 characters per visitor message, and 2,400 characters per
reply. The web server caps the JSON body at 80 KiB and allows 10 requests per IP
per minute. Lambda instances share this count in DynamoDB. Local development
uses a process-local count. Throttled replies include `Retry-After`.

The agent has two read-only project tools and allows up to two tool rounds and
three model calls per turn. The default OpenRouter model is `openai/gpt-6-luna`.
The agent has a 20-second turn budget. FastAPI gives AgentCore up to 25 seconds
and sends a brief unavailable response if its reply fails validation or the
runtime is unreachable. Page, asset, and health routes are independent of chat.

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

Follow the [AWS deployment notebook](../labs/aws_deployment.ipynb). Its manual
AWS Console step stores the OpenRouter key as plaintext in Secrets Manager.
It builds the AgentCore image for Linux ARM64 and the Lambda web image for
Linux x86-64 from the committed checkout, then deploys both by ECR digest.

The notebook creates the AgentCore execution role, publishes the runtime, and
points the named staging endpoint at its version. The [CloudFormation template](../deploy/web-lambda.json)
sets up the Lambda function, the HTTPS function URL, a scoped execution role,
and an on-demand DynamoDB table for chat limits. The execution role can update
the quota table and call the configured runtime and endpoint. The Lambda Web
Adapter forwards the site requests to FastAPI over loopback.
[AgentCore container contract](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/runtime-http-protocol-contract.html) · [Lambda container images](https://docs.aws.amazon.com/lambda/latest/dg/images-create.html) · [Lambda Web Adapter](https://github.com/aws/aws-lambda-web-adapter)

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
`.portfolio-checks/` along with the referenced ECR image digests.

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
and image parameters and the prior AgentCore endpoint version using the
notebook's rollback record. If production fails after a DNS cutover, restore
the recorded DNS target and verify the restored site over HTTPS.
