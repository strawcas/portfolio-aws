# Tech stack

This is the target stack for the Python portfolio on the `aws` branch. The
current website still runs on Next.js. The conversion requirements describe
the website behavior the Python app must preserve.
[Python conversion requirements](CONVERT_PYTHON.md)

## Application

- **`backend/`** uses Python 3.12, FastAPI, Uvicorn, and Pydantic.
  `main.py` assembles the app, HTML routes, static files, and `GET /healthz`.
  `chat.py` validates `POST /api/chat`, applies request limits, invokes Chocnut,
  and translates failures into HTTP responses. Pydantic Settings loads
  server-side configuration. [FastAPI templates](https://fastapi.tiangolo.com/advanced/templates/)
- **`agent/`** uses LangGraph for Chocnut's decision and tool loop.
  `chocnut.py` builds the graph, `prompts.py` owns the persona and grounding
  rules, and `tools.py` exposes typed, read-only project search and lookup.
  `models.py` creates the OpenRouter client using
  `langchain-openrouter` (`ChatOpenRouter`). The agent runs within FastAPI and
  receives a fresh graph state on each request.
  [LangGraph quickstart](https://docs.langchain.com/oss/python/langgraph/quickstart) ·
  [ChatOpenRouter integration](https://docs.langchain.com/oss/python/integrations/chat/openrouter)
- **`data/`** holds version-controlled JSON for the public profile, projects,
  and contact links. `backend/catalog.py` validates the files at startup.
  The app supplies the same read-only catalog to Jinja2 and Chocnut's tools.
  The browser stores guest transcripts.
- **`frontend/`** uses Jinja2 templates in `templates/` and HTML, CSS, and native
  JavaScript in `static/`. Compile Tailwind CSS v4 at build time using its
  standalone CLI. Use browser JavaScript for chat, Web Storage, audio controls,
  and navigation. Keep GSAP and ScrollTrigger for existing motion and Three.js
  for the sphere demo. Serve built assets and existing public media from the
  Python app. [Tailwind CLI](https://tailwindcss.com/docs/installation/tailwind-cli)
- **`tests/`** uses pytest and FastAPI's test client for HTTP behavior, data
  validation, and agent runs with a stub model. Use Playwright's Python API to
  check desktop and mobile browser flows. Keep the live provider smoke test
  separate from the automated suite. [Testing FastAPI](https://fastapi.tiangolo.com/tutorial/testing/)

## Local development and configuration

Use `uv` with `pyproject.toml` and a committed `uv.lock`. Once the Python
scaffold and frontend build are in place, use these commands from the repo root.
[uv locking and syncing](https://docs.astral.sh/uv/concepts/projects/sync/)

```sh
uv sync --locked
uv run --locked uvicorn backend.main:app --reload
uv run --locked pytest
```

| Setting              | Purpose                                                                                                                                 |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `OPENROUTER_API_KEY` | Server-only credential. Use an ignored local `.env` for development and AWS Secrets Manager for production.                             |
| `OPENROUTER_MODEL`   | Exact OpenRouter model ID. Try a tool-capable NVIDIA Nemotron free variant first, subject to availability and passing both tool checks. |

Verify model and provider support for tool calling before deployment. Have the
provider honor the tool parameters, keep model and tool calls bounded per turn,
and surface capacity failures as a friendly retry message.
[OpenRouter tool calling](https://openrouter.ai/docs/guides/features/tool-calling) ·
[Free models](https://openrouter.ai/collections/free-models/)

## AWS deployment

- Build one Linux Docker image with the locked Python dependencies, templates,
  compiled CSS, browser scripts, portfolio data, and media. Run Uvicorn on
  `0.0.0.0:8000`, expose port 8000, and deploy it to **Elastic Beanstalk's
  single-container Docker platform**. [Elastic Beanstalk Docker packaging](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/single-container-docker-configuration.html)
- Serve the site and API under the same HTTPS origin. Configure the load
  balancer with an ACM certificate and point health checks to `/healthz`. The
  health route checks app readiness without calling the model.
  [Elastic Beanstalk load balancer](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/environments-cfg-alb.html)
- Inject the OpenRouter credential using Elastic Beanstalk's Secrets Manager
  integration. Rate-limit the public chat route and set a provider budget
  before opening it to traffic. Send request outcomes, latencies, and tool names
  to CloudWatch while keeping chat text and credentials out of application logs.
  [Elastic Beanstalk environment secrets](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/AWSHowTo.secrets.env-vars.html)
