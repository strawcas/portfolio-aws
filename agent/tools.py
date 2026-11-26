import json
import re
from typing import Annotated

from langchain_core.tools import tool
from pydantic import Field

from portfolio_shared.content import Project


def bounded_result(result: dict) -> dict:
    if len(json.dumps(result).encode()) > 16 * 1024:
        return {"error": "The catalog result exceeds the lookup limit."}
    return result


def project_tools(projects: list[Project]):
    catalog = {project.id: project for project in projects}

    @tool
    def search_projects(
        query: Annotated[str, Field(min_length=1, max_length=120)],
    ) -> dict:
        """Find portfolio projects by name, technology, or a short descriptive phrase."""
        term = query.strip().casefold()
        words = set(re.findall(r"[\w+#.-]+", term))
        if not words:
            return {"projects": []}

        def relevance(project: Project) -> tuple[bool, int]:
            keywords = " ".join(
                [project.id, project.name, project.category, *project.stack]
            ).casefold()
            description = project.description.casefold()
            return term in keywords, (
                3 * len(words.intersection(re.findall(r"[\w+#.-]+", keywords)))
                + len(words.intersection(re.findall(r"[\w+#.-]+", description)))
            )

        matches = [(relevance(project), project) for project in projects]
        matches.sort(key=lambda pair: pair[0], reverse=True)
        return bounded_result(
            {
                "projects": [
                    {
                        "id": project.id,
                        "name": project.name,
                        "category": project.category,
                        "description": project.description[:420],
                        "stack": project.stack[:18],
                        "demoUrl": project.demoUrl,
                        "githubUrl": project.githubUrl,
                    }
                    for score, project in matches[:4]
                    if any(score)
                ]
            }
        )

    @tool
    def get_project(
        project_id: Annotated[str, Field(min_length=1, max_length=80)],
    ) -> dict:
        """Look up facts, course context, and links for one project by its portfolio ID."""
        project = catalog.get(project_id.strip().casefold())
        if project is None:
            return {"found": False}
        return bounded_result(
            {
                "found": True,
                "id": project.id,
                "name": project.name,
                "category": project.category,
                "description": project.description[:1_000],
                "stack": project.stack[:18],
                "details": [detail[:500] for detail in project.details[:12]],
                "demoUrl": project.demoUrl,
                "githubUrl": project.githubUrl,
            }
        )

    return [search_projects, get_project]
