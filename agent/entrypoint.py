import asyncio
import logging
from time import monotonic

import httpx
from bedrock_agentcore.runtime import BedrockAgentCoreApp
from langsmith import tracing_context
from openrouter.errors import OpenRouterError
from pydantic import ValidationError
from starlette.responses import JSONResponse

from portfolio_shared.chat import DATA, MODEL_TIMEOUT, Transcript
from portfolio_shared.content import load_content, load_profile

from .graph import build_graph, run_turn, system_prompt
from .model import openrouter_model
from .tools import project_tools

logger = logging.getLogger("uvicorn.error.chocnut")


def create_runtime(model_factory=openrouter_model):
    app = BedrockAgentCoreApp()
    projects, contact = load_content(DATA)
    tools = project_tools(projects)
    prompt = system_prompt(load_profile(), contact)

    @app.entrypoint
    async def invoke(payload):
        start = monotonic()

        def failure(outcome: str, status: int, provider_status: int | None = None):
            logger.warning(
                "chocnut_turn outcome=%s latency_ms=%d provider_status=%s",
                outcome,
                (monotonic() - start) * 1000,
                provider_status,
            )
            return JSONResponse({"error": outcome}, status_code=status)

        try:
            transcript = Transcript.model_validate(payload)
        except ValidationError:
            return failure("invalid_request", 400)

        try:
            with tracing_context(enabled=False):
                async with asyncio.timeout(MODEL_TIMEOUT):
                    async with model_factory() as model:
                        if model is None:
                            return failure("unavailable", 503)
                        result = await run_turn(
                            build_graph(model, tools), prompt, transcript
                        )
        except (TimeoutError, httpx.TimeoutException):
            return failure("timeout", 504)
        except OpenRouterError as exc:
            status = exc.status_code
            return failure("provider_error", 503 if status == 429 else 502, status)
        except Exception:  # noqa: BLE001
            # Provider and graph exceptions can embed prompts or headers.
            return failure("failed", 502)

        logger.info(
            "chocnut_turn outcome=success latency_ms=%d tools_used=%d input_tokens=%d output_tokens=%d",
            (monotonic() - start) * 1000,
            result["tools_used"],
            result["input_tokens"],
            result["output_tokens"],
        )
        return result["reply"].model_dump()

    return app


app = create_runtime()
