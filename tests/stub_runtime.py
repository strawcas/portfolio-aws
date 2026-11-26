import json
from contextlib import asynccontextmanager

from langchain_core.messages import AIMessage, ToolMessage

from agent.entrypoint import create_runtime


class CatalogModel:
    def bind_tools(self, tools):
        assert {tool.name for tool in tools} == {"search_projects", "get_project"}
        return self

    async def ainvoke(self, messages):
        last = messages[-1]
        reply = {
            "usage_metadata": {
                "input_tokens": 70,
                "output_tokens": 12,
                "total_tokens": 82,
            }
        }
        if isinstance(last, ToolMessage):
            facts = json.loads(last.content)
            if "projects" in facts:
                if not facts["projects"]:
                    return AIMessage(
                        content="I couldn't find a project in the portfolio.", **reply
                    )
                project = facts["projects"][0]
                text = f"{project['name']} uses LangGraph. {project['githubUrl']}"
            else:
                text = next(detail for detail in facts["details"] if "course" in detail)
            return AIMessage(content=text, **reply)
        if "course" in last.content.casefold() and "UnderCover" in messages[-2].content:
            name, args = "get_project", {"project_id": "undercover"}
        else:
            name, args = (
                "search_projects",
                {
                    "query": "LangGraph"
                    if "LangGraph" in last.content
                    else "not-in-catalog"
                },
            )
        return AIMessage(
            content="",
            tool_calls=[{"name": name, "args": args, "id": "lookup"}],
            **reply,
        )


@asynccontextmanager
async def model_factory():
    yield CatalogModel()


app = create_runtime(model_factory)
