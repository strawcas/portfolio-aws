# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim AS assets
WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY postcss.config.mjs ./
COPY frontend frontend
COPY data data
RUN npm run build

FROM ghcr.io/astral-sh/uv:0.13.4 AS uv

FROM python:3.12-slim AS dependencies
ENV UV_PROJECT_ENVIRONMENT=/opt/venv UV_PYTHON_DOWNLOADS=never
WORKDIR /build
COPY --from=uv /uv /usr/local/bin/uv
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev --no-install-project --no-cache

FROM python:3.12-slim AS web
ENV PATH="/opt/venv/bin:$PATH" PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY --from=dependencies /opt/venv /opt/venv
COPY --from=assets /build/frontend/dist frontend/dist
COPY backend backend
COPY portfolio_shared portfolio_shared
COPY data data
COPY public public
RUN python -m portfolio_shared.content
USER 10001
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
    CMD ["python", "-c", "from urllib.request import urlopen; urlopen('http://127.0.0.1:8000/healthz', timeout=3).close()"]
CMD ["uvicorn", "backend.main:app", "--host", "0.0.0.0", "--port", "8000"]

FROM web AS lambda
COPY --from=public.ecr.aws/awsguru/aws-lambda-adapter:1.1.0 /lambda-adapter /opt/extensions/lambda-adapter
ENV AWS_LWA_PORT=8000 AWS_LWA_READINESS_CHECK_PATH=/healthz
WORKDIR /var/task
CMD ["uvicorn", "backend.main:app", "--app-dir", "/app", "--host", "127.0.0.1", "--port", "8000", "--no-proxy-headers"]

FROM web AS standalone
