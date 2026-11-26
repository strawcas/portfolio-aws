import asyncio
import os
from dataclasses import dataclass
from threading import Lock
from typing import Protocol
from urllib.parse import urlsplit
from uuid import uuid4

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError, ReadTimeoutError
from httpx2 import AsyncClient, HTTPError, TimeoutException
from pydantic import ValidationError

from portfolio_shared.chat import (
    AGENT_TIMEOUT,
    MAX_AGENT_BYTES,
    BodyTooLarge,
    Reply,
    Transcript,
    read_body,
)


class AgentError(Exception):
    def __init__(self, status: int):
        self.status = status
        super().__init__(status)


class AgentClient(Protocol):
    async def invoke(self, transcript: Transcript) -> Reply: ...


def validated_reply(status: int, body: bytes | bytearray) -> Reply:
    if status != 200:
        raise AgentError(status if status in {503, 504} else 502)
    try:
        return Reply.model_validate_json(body)
    except ValidationError:
        raise AgentError(502) from None


class UnconfiguredAgent:
    async def invoke(self, transcript: Transcript) -> Reply:
        raise AgentError(503)


@dataclass
class LocalAgent:
    client: AsyncClient
    url: str

    async def invoke(self, transcript: Transcript) -> Reply:
        try:
            async with asyncio.timeout(AGENT_TIMEOUT):
                async with self.client.stream(
                    "POST",
                    self.url,
                    json=transcript.model_dump(),
                    headers={"Accept-Encoding": "identity"},
                ) as response:
                    if response.status_code != 200:
                        return validated_reply(response.status_code, b"")
                    body = await read_body(response.aiter_bytes(), MAX_AGENT_BYTES)
                    return validated_reply(response.status_code, body)
        except (TimeoutError, TimeoutException):
            raise AgentError(504) from None
        except (HTTPError, BodyTooLarge):
            raise AgentError(502) from None


class AwsAgent:
    def __init__(self, arn: str, region: str, qualifier: str):
        self.arn = arn
        self.region = region
        self.qualifier = qualifier
        self.client = None
        self.client_lock = Lock()

    def invoke_sync(self, transcript: Transcript) -> Reply:
        with self.client_lock:
            if self.client is None:
                self.client = boto3.session.Session().client(
                    "bedrock-agentcore",
                    region_name=self.region,
                    config=Config(
                        connect_timeout=3,
                        read_timeout=22,
                        retries={"total_max_attempts": 1},
                    ),
                )
        result = self.client.invoke_agent_runtime(
            agentRuntimeArn=self.arn,
            qualifier=self.qualifier,
            runtimeSessionId=str(uuid4()),
            contentType="application/json",
            accept="application/json",
            payload=transcript.model_dump_json().encode(),
        )
        stream = result["response"]
        try:
            status = result["statusCode"]
            if status != 200:
                return validated_reply(status, b"")
            body = stream.read(MAX_AGENT_BYTES + 1)
            if len(body) > MAX_AGENT_BYTES:
                raise AgentError(502)
            return validated_reply(status, body)
        finally:
            stream.close()

    async def invoke(self, transcript: Transcript) -> Reply:
        try:
            async with asyncio.timeout(AGENT_TIMEOUT):
                return await asyncio.to_thread(self.invoke_sync, transcript)
        except (TimeoutError, ReadTimeoutError):
            raise AgentError(504) from None
        except ClientError as exc:
            code = exc.response.get("Error", {}).get("Code")
            status = exc.response.get("ResponseMetadata", {}).get("HTTPStatusCode")
            if code in {
                "ThrottlingException",
                "ServiceUnavailableException",
            } or status in {429, 503}:
                raise AgentError(503) from None
            if status == 504:
                raise AgentError(504) from None
            raise AgentError(502) from None
        except (BotoCoreError, KeyError, ValueError):
            raise AgentError(502) from None


def configured_agent(client: AsyncClient) -> AgentClient:
    mode = os.getenv("PORTFOLIO_AGENT_MODE", "local").strip()
    if mode == "local":
        url = os.getenv(
            "AGENTCORE_LOCAL_URL", "http://127.0.0.1:8080/invocations"
        ).strip()
        try:
            parts = urlsplit(url)
            if (
                parts.scheme == "http"
                and parts.hostname in {"127.0.0.1", "::1"}
                and 0 < (parts.port or 80) <= 65535
                and parts.path == "/invocations"
                and not any(
                    (parts.username, parts.password, parts.query, parts.fragment)
                )
            ):
                return LocalAgent(client, url)
        except ValueError:
            pass
    if mode == "aws":
        arn = os.getenv("AGENTCORE_RUNTIME_ARN", "").strip()
        region = os.getenv("AGENTCORE_REGION", "").strip()
        qualifier = os.getenv("AGENTCORE_QUALIFIER", "DEFAULT").strip()
        if arn and region and qualifier:
            return AwsAgent(arn, region, qualifier)
    return UnconfiguredAgent()
