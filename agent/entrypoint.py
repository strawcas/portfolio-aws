import asyncio
import logging
from functools import partial
from time import monotonic

import httpx
from bedrock_agentcore.runtime import BedrockAgentCoreApp
from langsmith import tracing_context
from openrouter.errors import OpenRouterError
from pydantic import ValidationError
from starlette.responses import JSONResponse

from portfolio_shared.chat import DATA, MODEL_TIMEOUT, Reply, Transcript
from portfolio_shared.content import load_content, load_profile

from .graph import build_graph, run_turn, system_prompt
from .model import openrouter_model
from .relevance import CLARIFICATION, REDIRECT, InvalidJudgeResponse, judge_relevance
from .tools import project_tools

logger = logging.getLogger("uvicorn.error.chocnut")


def create_runtime(model_factory=openrouter_model, judge=None):
    app = BedrockAgentCoreApp()
    projects, contact = load_content(DATA)
    tools = project_tools(projects)
    prompt = system_prompt(load_profile(), contact)
    if judge is None:
        judge = partial(
            judge_relevance, project_names=tuple(project.name for project in projects)
        )

    @app.entrypoint
    async def invoke(payload):
        start = monotonic()
        judge_pending = False
        judge_start = None

        def log_judge(level, outcome, reason=None, usage=None):
            usage = usage or {}
            latency = (
                int((monotonic() - judge_start) * 1000)
                if judge_start is not None else None
            )
            logger.log(
                level,
                "chocnut_judge outcome=%s reason=%s latency_ms=%s input_tokens=%s output_tokens=%s cost=%s",
                outcome,
                reason,
                latency,
                usage.get("input_tokens"),
                usage.get("output_tokens"),
                usage.get("cost"),
            )

        def failure(
            outcome: str, status: int, provider_status: int | None = None, *, usage=None
        ):
            if judge_pending:
                log_judge(logging.WARNING, outcome, usage=usage)
            logger.warning(
                "chocnut_turn outcome=%s latency_ms=%d provider_status=%s",
                outcome,
                (monotonic() - start) * 1000,
                provider_status,
            )
            return JSONResponse({"error": outcome}, status_code=status)

        def complete(
            reply: Reply, *, outcome="success", tools_used=0, input_tokens=None, output_tokens=None
        ):
            logger.info(
                "chocnut_turn outcome=%s latency_ms=%d tools_used=%d input_tokens=%s output_tokens=%s",
                outcome,
                (monotonic() - start) * 1000,
                tools_used,
                input_tokens,
                output_tokens,
            )
            return reply.model_dump()

        try:
            transcript = Transcript.model_validate(payload)
        except ValidationError:
            return failure("invalid_request", 400)

        judge_pending = True
        try:
            with tracing_context(enabled=False):
                async with asyncio.timeout(MODEL_TIMEOUT):
                    async with model_factory() as model:
                        if model is None:
                            return failure("unavailable", 503)
                        judge_start = monotonic()
                        judgment = await judge(model, transcript)
                        decision = judgment.decision
                        log_judge(
                            logging.INFO, decision.decision, decision.reason, judgment.usage
                        )
                        judge_pending = False
                        if decision.decision == "reject":
                            text = CLARIFICATION if decision.reason == "needs_context" else REDIRECT
                            reply = Reply(reply=text)
                        else:
                            result = await run_turn(
                                build_graph(model, tools),
                                prompt,
                                transcript,
                                mixed=decision.reason == "mixed",
                            )
        except (TimeoutError, httpx.TimeoutException):
            return failure("timeout", 504)
        except InvalidJudgeResponse as exc:
            return failure("invalid_judge_response", 502, usage=exc.usage)
        except OpenRouterError as exc:
            status = exc.status_code
            return failure("provider_error", 503 if status in {429, 503} else 502, status)
        except Exception:  # noqa: BLE001
            # Provider and graph exceptions can embed prompts or headers.
            return failure("failed", 502)

        if decision.decision == "reject":
            return complete(reply, outcome="rejected")
        return complete(**result)

    return app


app = create_runtime()
