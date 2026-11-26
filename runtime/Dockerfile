# syntax=docker/dockerfile:1
FROM ghcr.io/astral-sh/uv:0.13.4 AS uv

FROM python:3.12-slim AS dependencies
ENV UV_PROJECT_ENVIRONMENT=/opt/venv UV_PYTHON_DOWNLOADS=never
WORKDIR /build
COPY --from=uv /uv /usr/local/bin/uv
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --extra agent --no-dev --no-install-project --no-cache

FROM python:3.12-slim
ENV PATH="/opt/venv/bin:$PATH" PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 AGENTCORE_HOST=0.0.0.0
WORKDIR /app
COPY --from=dependencies /opt/venv /opt/venv
COPY agent agent
COPY runtime/main.py runtime/
COPY portfolio_shared portfolio_shared
COPY data data
RUN python -m portfolio_shared.content
USER 10001
EXPOSE 8080
CMD ["python", "-m", "runtime.main"]
