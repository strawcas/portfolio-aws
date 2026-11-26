import mimetypes
import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from httpx2 import AsyncBaseTransport, AsyncClient, Limits

from portfolio_shared.chat import AGENT_TIMEOUT, DATA
from portfolio_shared.content import load_content, load_profile

from . import chat
from .agent_client import configured_agent

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "frontend" / "dist"
PUBLIC = ROOT / "public"
mimetypes.add_type("font/woff2", ".woff2")
mimetypes.add_type("image/x-icon", ".ico")


def create_app(
    *, dist: Path = DIST, agent_transport: AsyncBaseTransport | None = None
) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        load_content(DATA)
        load_profile()
        async with AsyncClient(
            limits=Limits(max_connections=12),
            timeout=AGENT_TIMEOUT,
            transport=agent_transport,
            trust_env=False,
        ) as client:
            app.state.agent = configured_agent(client)
            table = os.getenv("CHAT_RATE_LIMIT_TABLE", "").strip()
            app.state.chat_limiter = chat.DynamoRateLimiter(table) if table else chat.RateLimiter()
            yield

    app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
    app.include_router(chat.router)

    @app.api_route(
        "/healthz", methods=["GET", "HEAD"], response_class=PlainTextResponse
    )
    def health():
        return "ok"

    def page(filename: str):
        def serve():
            path = dist / filename
            if not path.is_file():
                return PlainTextResponse(
                    "Portfolio build is unavailable.", status_code=503
                )
            return FileResponse(
                path, media_type="text/html", headers={"Cache-Control": "no-cache"}
            )

        return serve

    for route in ("/", "/projects", "/chat", "/sphere", "/testing"):
        name = route.strip("/") or "index"
        app.add_api_route(
            route, page(f"{name}.html"), methods=["GET", "HEAD"], name=name
        )

    for prefix in ("assets", "static"):
        if (dist / prefix).is_dir():
            app.mount(f"/{prefix}", StaticFiles(directory=dist / prefix), name=prefix)
    app.mount("/", StaticFiles(directory=PUBLIC), name="public")
    return app


app = create_app()
