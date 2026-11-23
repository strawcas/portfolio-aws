import mimetypes
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, HTMLResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates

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


def create_app(data_dir: Path = DATA) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        projects, contact = load_content(data_dir)
        app.state.projects = projects
        app.state.featured = [project for project in projects if project.featured][:3]
        app.state.contact = contact
        yield

    app = FastAPI(
        lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None
    )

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
