# Tech stack

The portfolio uses React and FastAPI for the website and Amazon Bedrock
AgentCore Runtime for Chocnut. The same AgentCore SDK launcher also runs on
the laptop. [Migration plan](COMPLETE_MIGRATION_PLAN.md)

| Directory | Responsibility |
| --- | --- |
| `frontend/` | React JSX, Vite prerendering and browser hydration, Tailwind CSS, CSS Modules, GSAP and ScrollTrigger, and Three.js. Montserrat, Geist, and Geist Mono are served locally. |
| `backend/` | FastAPI and Uvicorn serve the route-specific HTML, media, and health check. The chat endpoint validates transcripts and invokes the AgentCore SDK over loopback or AgentCore Runtime through boto3. |
| `agent/` | LangGraph routes project-tool calls and bounds each turn. LangChain supplies the message, model, and tool interfaces. The OpenRouter integration supplies the model. |
| `runtime/` | The AgentCore SDK launcher and the separate Linux ARM64 Docker image. |
| `portfolio_shared/` and `data/` | Shared validation and contracts, plus the public profile, contact links, and project catalog consumed by both deployments. |
| `tests/` and `e2e/` | pytest for Python and service contracts, and Playwright for browser flows against the FastAPI-served build. |

Setup and test commands are in the [README](../README.md). The deployment guide
covers Elastic Beanstalk, the AgentCore runtime image, credentials, HTTPS,
staging verification, and rollback. [Portfolio deployment](MIGRATION_DEPLOYMENT.md)
