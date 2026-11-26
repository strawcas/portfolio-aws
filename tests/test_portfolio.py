import json
from urllib.parse import quote

import pytest
from bs4 import BeautifulSoup
from fastapi.testclient import TestClient

from backend.main import PUBLIC, app
from portfolio_shared.chat import DATA
from portfolio_shared.content import load_content

SITE_TITLE = "Joseph Gabriel Castro | Software Engineer / AI Agent Developer"
SITE_DESCRIPTION = "Portfolio of Joseph Gabriel Castro"


@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client


def parse_page(client, path):
    response = client.get(path)
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/html")
    return BeautifulSoup(response.text, "html.parser")


@pytest.mark.parametrize(
    ("path", "title", "description", "headline"),
    [
        ("/", SITE_TITLE, SITE_DESCRIPTION, "I'm Joseph Gabriel Castro"),
        (
            "/projects",
            "Projects | Joseph Gabriel Castro",
            "A collection of web, mobile, and full-stack projects by Joseph Gabriel Castro.",
            "All projects.",
        ),
        (
            "/chat",
            "Chocnut | Joseph Gabriel Castro",
            "Ask Chocnut about Joseph's projects, skills, and experience.",
            "Chocnut",
        ),
        ("/sphere", SITE_TITLE, SITE_DESCRIPTION, None),
        ("/testing", SITE_TITLE, SITE_DESCRIPTION, None),
    ],
)
def test_metadata_and_headings(client, path, title, description, headline):
    page = parse_page(client, path)
    assert page.html["lang"] == "en"
    assert page.title.string == title
    assert page.select_one('meta[name="description"]')["content"] == description
    headings = page.select("h1")
    if headline:
        assert len(headings) == 1
        assert headings[0].get_text(" ", strip=True).startswith(headline)
    else:
        assert not page.select("h1, h2, h3, h4")


def test_home_sections_and_links(client):
    page = parse_page(client, "/")
    assert [section["id"] for section in page.select("section[id]")] == [
        "skills",
        "experience",
        "projects",
        "about",
        "contact",
    ]
    assert page.select_one("#top")
    assert page.select_one("[data-magnetic-zone] a")["href"] == "#projects"
    assert page.select_one('#projects a[href="/projects"]')
    for link in page.select('a[href^="#"]'):
        assert page.find(id=link["href"][1:])

    contact = json.loads((DATA / "contact.json").read_text(encoding="utf-8"))
    contact_urls = set(contact.values()) - {contact["email"]}
    contact_urls.add(f"mailto:{contact['email']}")
    assert contact_urls <= {link["href"] for link in page.select("#contact a")}

    archive = parse_page(client, "/projects")
    assert archive.select_one('a[href="/"]')
    assert archive.select_one('a[href="/#contact"]')


def test_projects_follow_the_catalog(client):
    catalog = json.loads((DATA / "projects.json").read_text(encoding="utf-8"))
    featured = [project for project in catalog if project.get("featured")][:3]
    for path, projects, heading in (
        ("/", featured, "h3"),
        ("/projects", catalog, "h2"),
    ):
        cards = parse_page(client, path).select("article.projects-card")
        assert [card["aria-labelledby"] for card in cards] == [
            project["id"] + "-heading" for project in projects
        ]
        for index, (card, project) in enumerate(zip(cards, projects)):
            assert ("projects-wide" in card["class"]) == (path == "/" and index == 0)
            assert card.select_one(heading).get_text(strip=True) == project["name"]
            assert (
                card.select_one(".projects-description").get_text(strip=True)
                == project["description"]
            )
            assert [
                item.string for item in card.select(".projects-stack li")
            ] == project.get("stack", [])
            assert [item.string for item in card.select("details li")] == project.get(
                "details", []
            )
            assert [link["href"] for link in card.select(".projects-links a")] == [
                project[key] for key in ("demoUrl", "githubUrl") if project.get(key)
            ]
            if project.get("image"):
                image = card.select_one("img")
                assert image["src"] == project["image"]
                assert image["alt"] == (
                    project.get("imageAlt") or f"{project['name']} preview"
                )


@pytest.fixture
def test_data(tmp_path):
    (tmp_path / "contact.json").write_bytes((DATA / "contact.json").read_bytes())
    return tmp_path


def test_empty_catalog(test_data):
    (test_data / "projects.json").write_text("[]", encoding="utf-8")
    projects, contact = load_content(test_data)
    assert projects == []
    assert contact.resume.startswith("/")


def test_single_featured_project_with_optional_fields_omitted(test_data):
    (test_data / "projects.json").write_text(
        json.dumps(
            [
                {"id": "archive", "name": "Archive only", "description": "First"},
                {
                    "id": "featured",
                    "name": "<Test>",
                    "description": "Second",
                    "featured": True,
                },
            ]
        ),
        encoding="utf-8",
    )
    projects, _ = load_content(test_data)
    [featured] = [project for project in projects if project.featured]
    assert featured.name == "<Test>"
    assert not (
        featured.stack or featured.details or featured.demoUrl or featured.githubUrl
    )
    assert [project.id for project in projects] == ["archive", "featured"]


@pytest.mark.parametrize(
    ("kind", "message"),
    [
        ("duplicate", "must be unique"),
        ("bad-url", "root-relative path"),
        ("bad-contact", "Field required"),
    ],
)
def test_invalid_data_fails_validation(test_data, kind, message):
    project = {"id": "test", "name": "Test", "description": "Test"}
    projects = [project]
    if kind == "duplicate":
        projects.append(project)
    elif kind == "bad-url":
        project["demoUrl"] = "javascript:alert(1)"
    else:
        (test_data / "contact.json").write_text("{}", encoding="utf-8")
    (test_data / "projects.json").write_text(json.dumps(projects), encoding="utf-8")
    with pytest.raises(ValueError, match=message):
        load_content(test_data)


def test_health_and_missing_paths(client):
    response = client.get("/healthz")
    assert (response.status_code, response.text) == (200, "ok")
    for path in (
        "/missing",
        "/missing.png",
        "/static/nonexistent.css",
        "/static/..%2fmain.py",
        "/_next/static/app.js",
        "/assets/missing.js",
    ):
        assert client.get(path).status_code == 404


ASSET_TYPES = {
    ".gif": "image/gif",
    ".ico": "image/x-icon",
    ".jpg": "image/jpeg",
    ".mp3": "audio/mpeg",
    ".pdf": "application/pdf",
    ".png": "image/png",
}


@pytest.mark.parametrize(
    "filename",
    sorted(path.name for path in PUBLIC.iterdir() if path.suffix in ASSET_TYPES),
)
def test_published_assets(client, filename):
    response = client.head("/" + quote(filename))
    assert response.status_code == 200
    assert (
        response.headers["content-type"] == ASSET_TYPES["." + filename.split(".")[-1]]
    )
    assert int(response.headers["content-length"]) > 0


def test_audio_range_request(client):
    track = "Amie Blu - trees for the wood.mp3"
    response = client.get("/" + quote(track), headers={"Range": "bytes=5-20"})
    assert response.status_code == 206
    assert (
        response.headers["content-range"]
        == f"bytes 5-20/{(PUBLIC / track).stat().st_size}"
    )
    with (PUBLIC / track).open("rb") as file:
        file.seek(5)
        assert response.content == file.read(16)
