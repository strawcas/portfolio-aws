import mimetypes
import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, HTMLResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from httpx2 import AsyncBaseTransport, AsyncClient, Limits

from . import chat
from .content import load_content


PACKAGE = Path(__file__).resolve().parent
ROOT = PACKAGE.parent
DATA = ROOT / "src" / "_data"
PUBLIC = ROOT / "public"
ICONS = ROOT / "src" / "app"
DEFAULT_TITLE = "Joseph Gabriel Castro | Software Engineer / AI Agent Developer"
DEFAULT_DESCRIPTION = "Portfolio of Joseph Gabriel Castro"
templates = Jinja2Templates(directory=PACKAGE / "templates")
mimetypes.add_type("font/woff2", ".woff2")


def create_app(
    data_dir: Path = DATA, *, chat_transport: AsyncBaseTransport | None = None
) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        projects, contact = load_content(data_dir)
        app.state.projects = projects
        app.state.featured = [project for project in projects if project.featured][:3]
        app.state.contact = contact
        app.state.chat_prompt = chat.build_system_prompt(
            DATA / "chatbot-profile.json", projects, contact
        )
        app.state.chat_limiter = chat.RateLimiter()
        app.state.chat_model = os.getenv("OPENROUTER_MODEL", "").strip() or chat.DEFAULT_MODEL
        key = os.getenv("OPENROUTER_API_KEY", "").strip()
        app.state.chat_client = None
        if key and key.isascii() and key.isprintable():
            async with AsyncClient(
                headers={"Authorization": f"Bearer {key}", "Accept-Encoding": "identity"},
                limits=Limits(max_connections=12),
                timeout=chat.PROVIDER_TIMEOUT,
                transport=chat_transport,
            ) as client:
                app.state.chat_client = client
                yield
        else:
            chat.logger.info("chat_provider_unconfigured")
            yield

    app = FastAPI(
        lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None
    )
    app.include_router(chat.router)

    def page(
        request: Request,
        name: str,
        title: str = DEFAULT_TITLE,
        description: str = DEFAULT_DESCRIPTION,
        **context,
    ) -> HTMLResponse:
        return templates.TemplateResponse(
            request=request,
            name=f"{name}.html",
            context={
                "title": title,
                "description": description,
                "contact": app.state.contact,
                "chat_limits": {
                    "messages": chat.MAX_MESSAGES,
                    "inputChars": chat.MAX_INPUT_CHARS,
                    "replyChars": chat.MAX_REPLY_CHARS,
                    "historyChars": chat.MAX_HISTORY_CHARS,
                    "requestBytes": chat.MAX_REQUEST_BYTES,
                },
                **context,
            },
        )

    @app.api_route("/", methods=["GET", "HEAD"], response_class=HTMLResponse)
    def home(request: Request):
        return page(request, "home", projects=app.state.featured)

    @app.api_route("/projects", methods=["GET", "HEAD"], response_class=HTMLResponse)
    def projects(request: Request):
        return page(
            request,
            "projects",
            title="Projects | Joseph Gabriel Castro",
            description=(
                "A collection of web, mobile, and full-stack projects "
                "by Joseph Gabriel Castro."
            ),
            projects=app.state.projects,
        )

    @app.api_route("/sphere", methods=["GET", "HEAD"], response_class=HTMLResponse)
    def sphere(request: Request):
        return page(request, "sphere")

    @app.api_route("/testing", methods=["GET", "HEAD"], response_class=HTMLResponse)
    def testing(request: Request):
        return page(request, "testing")

    @app.api_route("/chat", methods=["GET", "HEAD"], response_class=HTMLResponse)
    def chat_page(request: Request):
        return page(
            request,
            "chat",
            title="Chocnut | Joseph Gabriel Castro",
            description="Ask Chocnut about Joseph's projects, skills, and experience.",
            standalone_chat=True,
        )

    @app.api_route("/favicon.ico", methods=["GET", "HEAD"], include_in_schema=False)
    def favicon():
        return FileResponse(ICONS / "favicon.ico", media_type="image/x-icon")

    @app.api_route("/icon.png", methods=["GET", "HEAD"], include_in_schema=False)
    def icon():
        return FileResponse(ICONS / "icon.png", media_type="image/png")

    @app.api_route("/healthz", methods=["GET", "HEAD"], response_class=PlainTextResponse)
    def health():
        return "ok"

    app.mount("/static", StaticFiles(directory=PACKAGE / "static"), name="static")
    app.mount("/", StaticFiles(directory=PUBLIC), name="public")
    return app


app = create_app()
