import json
from contextlib import asynccontextmanager

from langchain_core.messages import AIMessage, ToolMessage

from agent.entrypoint import create_runtime
from agent.relevance import JudgeDecision, JudgeResult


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
                text = "\n".join(
                    f"{project['name']} uses LangGraph. {project['githubUrl']}"
                    for project in facts["projects"]
                )
            else:
                text = next(detail for detail in facts["details"] if "course" in detail)
            return AIMessage(content=text, **reply)
        question = last.content.casefold()
        if "course" in question and "UnderCover" in messages[-2].content:
            name, args = "get_project", {"project_id": "undercover"}
        else:
            query = next(
                (
                    term
                    for term in ("UnderCover", "Strawcas HR", "LangGraph")
                    if term.casefold() in question
                ),
                "not-in-catalog",
            )
            name, args = "search_projects", {"query": query}
        return AIMessage(
            content="",
            tool_calls=[{"name": name, "args": args, "id": "lookup"}],
            **reply,
        )


@asynccontextmanager
async def model_factory():
    yield CatalogModel()


async def catalog_judge(_model, transcript):
    latest = transcript.messages[-1].text.casefold()
    prior = transcript.messages[:-1]
    if latest == "what is math?":
        decision = JudgeDecision(decision="reject", reason="unrelated")
    elif "course project?" in latest and not any("UnderCover" in turn.text for turn in prior):
        decision = JudgeDecision(decision="reject", reason="needs_context")
    else:
        decision = JudgeDecision(decision="allow", reason="portfolio")
    return JudgeResult(decision, {"input_tokens": 40, "output_tokens": 8})


app = create_runtime(model_factory, catalog_judge)
