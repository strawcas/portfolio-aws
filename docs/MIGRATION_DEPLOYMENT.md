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
reply. The web server caps the JSON body at 80 KiB and applies a 10-request limit
per IP per minute per process. Throttled replies include `Retry-After`.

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

Use the portfolio's AWS account and Region, staging DNS hostname and ACM
certificate, Elastic Beanstalk environment, AgentCore execution role, and ECR
repository. Build the runtime for Linux ARM64 and publish it under the tested
Git revision. Pass the resulting ECR image URI pinned by digest to AgentCore
Runtime. Select HTTP on port 8080 and keep public outbound network access to
OpenRouter. [AgentCore container contract](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/runtime-http-protocol-contract.html)

```bash
REVISION=$(git rev-parse HEAD)
aws ecr get-login-password --region "$AWS_REGION" |
  docker login --username AWS --password-stdin "$ECR_REGISTRY"
docker buildx build --platform linux/arm64 --provenance=false -f runtime/Dockerfile \
  -t "$ECR_REPOSITORY_URI:$REVISION" --push .
git archive --format=zip --output=".portfolio-checks/portfolio-$REVISION.zip" "$REVISION"
```

Store the OpenRouter key as a plaintext secret value in AWS Secrets Manager.
Set `AGENTCORE_OPENROUTER_SECRET_ID` to that secret's ARN in the runtime's
environment and set `OPENROUTER_MODEL` if a verified override is needed. Give
the runtime execution role permission to pull the ECR image, read this secret,
and write runtime logs. Configure a named runtime endpoint or use `DEFAULT` and
record its version. [AgentCore IAM permissions](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/runtime-permissions.html)

Upload the committed source archive as an Elastic Beanstalk Docker application
version. Set `PORTFOLIO_AGENT_MODE=aws`, `AGENTCORE_RUNTIME_ARN`, and
`AGENTCORE_REGION` on the web environment. Set `AGENTCORE_QUALIFIER` if using a
named endpoint. Grant the instance role `bedrock-agentcore:InvokeAgentRuntime`
on that runtime and endpoint. Attach the ACM certificate to the application
load balancer and point the staging hostname to it. [Elastic Beanstalk Docker](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/single-container-docker-configuration.html) · [InvokeAgentRuntime](https://docs.aws.amazon.com/bedrock-agentcore/latest/APIReference/API_InvokeAgentRuntime.html)

Set `FORWARDED_ALLOW_IPS` to the IP ranges of the trusted proxies that append
to the chain, including the Elastic Beanstalk reverse proxy and the load
balancer where applicable. Verify in staging that Uvicorn resolves the visitor
IP and that changing a client-supplied forwarding header cannot reset its
quota. Account for the process-local quota when testing replicas or workers.

```bash
PORTFOLIO_BASE_URL="$STAGING_ORIGIN" PORTFOLIO_CHAT_SMOKE=1 npm run test:browser
```

Verify the UnderCover tool lookup and course-project follow-up in the AgentCore
logs. Check latency, HTTP errors, tool counts, and token usage without recording
visitor transcripts. Check that pages and health still work when chat cannot be
reached. Record the Git revision, Elastic Beanstalk application version,
runtime ARN, endpoint qualifier, runtime version, and image digest.

## Switch traffic and roll back

Record the current production DNS target and deployment, including the
`www` redirect and what must be restored if the release fails. Keep the previous
deployment available until the new site has passed production checks. Install
the tested application and runtime versions using the production role and
provider settings. Confirm HTTPS for the apex and www hostnames, then switch
traffic to the new environment.

Run the staging checks again against the canonical production HTTPS origin.
Check `/healthz`, all five routes, the résumé and media links, audio range
requests, both chat views, and a grounded tool lookup. Monitor web health,
Chocnut errors and latency, and provider usage. Check that rendered pages make
no `/_next/` requests.

If a check fails after cutover, restore the recorded DNS target or the prior
Elastic Beanstalk application version. Restore the prior runtime version and
qualifier if the web deployment depends on it. Verify the restored site over
HTTPS.
