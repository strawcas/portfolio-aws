# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim AS assets
WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY python_portfolio/build-assets.mjs python_portfolio/
COPY python_portfolio/browser python_portfolio/browser
COPY python_portfolio/templates python_portfolio/templates
RUN npm run build:python

FROM ghcr.io/astral-sh/uv:0.13.4 AS uv

FROM python:3.12-slim AS dependencies
ENV UV_PROJECT_ENVIRONMENT=/opt/venv UV_PYTHON_DOWNLOADS=never
WORKDIR /build
COPY --from=uv /uv /usr/local/bin/uv
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev --no-install-project --no-cache

FROM python:3.12-slim
ENV PATH="/opt/venv/bin:$PATH" PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY --from=dependencies /opt/venv /opt/venv
COPY --from=assets /build/python_portfolio/static python_portfolio/static
COPY python_portfolio/*.py python_portfolio/
COPY python_portfolio/templates python_portfolio/templates
COPY src/_data/projects.json src/_data/contact.json src/_data/chatbot-profile.json src/_data/
COPY src/app/favicon.ico src/app/icon.png src/app/
COPY public public
USER 10001
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
    CMD ["python", "-c", "from urllib.request import urlopen; urlopen('http://127.0.0.1:8000/healthz', timeout=3).close()"]
CMD ["uvicorn", "python_portfolio.main:app", "--host", "0.0.0.0", "--port", "8000"]
