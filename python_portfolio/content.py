from pathlib import Path
from typing import Annotated
from urllib.parse import urlsplit

from pydantic import AfterValidator, BaseModel, Field, TypeAdapter


def site_url(value: str) -> str:
    if not value:
        return value
    if value != value.strip() or "\\" in value or any(ord(char) < 32 for char in value):
        raise ValueError("Use a root-relative path or an absolute HTTP(S) URL")
    url = urlsplit(value)
    if value.startswith("/") and not value.startswith("//"):
        return value
    if url.scheme in ("http", "https") and url.hostname:
        return value
    raise ValueError("Use a root-relative path or an absolute HTTP(S) URL")


SiteUrl = Annotated[str, AfterValidator(site_url)]


class Project(BaseModel):
    id: str = Field(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    name: str = Field(min_length=1)
    description: str = Field(min_length=1)
    category: str = ""
    stack: list[str] = Field(default_factory=list)
    details: list[str] = Field(default_factory=list)
    featured: bool = False
    image: SiteUrl = ""
    imageAlt: str = ""
    artwork: str = ""
    icon: str = ""
    demoUrl: SiteUrl = ""
    githubUrl: SiteUrl = ""


class Contact(BaseModel):
    email: str = Field(pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
    github: SiteUrl = Field(min_length=1)
    linkedin: SiteUrl = Field(min_length=1)
    resume: SiteUrl = Field(min_length=1)


def load_content(data_dir: Path) -> tuple[list[Project], Contact]:
    projects = TypeAdapter(list[Project]).validate_json(
        (data_dir / "projects.json").read_text(encoding="utf-8")
    )
    ids = {project.id for project in projects}
    if len(ids) != len(projects):
        raise ValueError("Project IDs in projects.json must be unique")
    contact = Contact.model_validate_json(
        (data_dir / "contact.json").read_text(encoding="utf-8")
    )
    return projects, contact
