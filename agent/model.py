import asyncio
import os
from contextlib import asynccontextmanager
from functools import lru_cache

import boto3
import httpx
from botocore.config import Config
from langchain_openrouter import ChatOpenRouter
from openrouter import OpenRouter

from portfolio_shared.chat import MAX_AGENT_BYTES, MODEL_TIMEOUT, BodyTooLarge

DEFAULT_MODEL = "openai/gpt-6-luna"
MAX_COMPLETION_TOKENS = 480


@lru_cache(maxsize=1)
def openrouter_secret(secret_id: str) -> str:
    client = boto3.session.Session().client(
        "secretsmanager",
        config=Config(
            connect_timeout=3, read_timeout=5, retries={"total_max_attempts": 1}
        ),
    )
    try:
        return client.get_secret_value(SecretId=secret_id)["SecretString"].strip()
    finally:
        client.close()


class BoundedStream(httpx.AsyncByteStream):
    def __init__(self, stream: httpx.AsyncByteStream):
        self.stream = stream

    async def __aiter__(self):
        size = 0
        async for chunk in self.stream:
            size += len(chunk)
            if size > MAX_AGENT_BYTES:
                await self.aclose()
                raise BodyTooLarge
            yield chunk

    async def aclose(self):
        await self.stream.aclose()


class BoundedTransport(httpx.AsyncHTTPTransport):
    async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
        response = await super().handle_async_request(request)
        if response.headers.get("content-encoding", "identity").lower() != "identity":
            await response.aclose()
            raise ValueError("Unexpected provider encoding")
        response.stream = BoundedStream(response.stream)
        return response


@asynccontextmanager
async def openrouter_model():
    key = os.getenv("OPENROUTER_API_KEY", "").strip()
    secret_id = os.getenv("AGENTCORE_OPENROUTER_SECRET_ID", "").strip()
    if not key and secret_id:
        key = await asyncio.to_thread(openrouter_secret, secret_id)
    if not key or not key.isascii() or not key.isprintable():
        yield None
        return

    async with httpx.AsyncClient(
        headers={"Accept-Encoding": "identity"},
        transport=BoundedTransport(),
        timeout=MODEL_TIMEOUT,
    ) as client:
        sdk = OpenRouter(
            api_key=key,
            async_client=client,
            timeout_ms=MODEL_TIMEOUT * 1_000,
            retry_config=None,
        )
        yield ChatOpenRouter(
            client=sdk,
            openrouter_api_key=key,
            model=os.getenv("OPENROUTER_MODEL", "").strip() or DEFAULT_MODEL,
            max_completion_tokens=MAX_COMPLETION_TOKENS,
            max_retries=0,
            reasoning={"effort": "low", "exclude": True},
            openrouter_provider={
                "allow_fallbacks": False,
                "require_parameters": True,
                "data_collection": "deny",
            },
        )
