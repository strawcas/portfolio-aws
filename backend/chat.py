import asyncio
import json
import logging
import os
from hashlib import sha256
from ipaddress import ip_address
from math import ceil
from time import monotonic, time

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError
from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse
from pydantic import ValidationError
from starlette.requests import ClientDisconnect

from portfolio_shared.chat import MAX_REQUEST_BYTES, BodyTooLarge, Transcript, read_body

from .agent_client import AgentError

REQUEST_TIMEOUT = 8
REQUESTS_PER_MINUTE = 10
MAX_RATE_LIMIT_ENTRIES = 2_048
UNAVAILABLE = "I couldn't reply just now. Please try again in a moment."
THROTTLED = "Too many messages. Please wait a moment before trying again."

router = APIRouter()
logger = logging.getLogger("uvicorn.error.chocnut")


class RateLimiter:
    def __init__(self):
        self.window = -1
        self.counts: dict[str, int] = {}

    async def retry_after(self, address: str) -> int:
        now = monotonic()
        window = int(now // 60)
        if window != self.window:
            self.window = window
            self.counts.clear()
        count = self.counts.get(address, 0)
        if count >= REQUESTS_PER_MINUTE or (
            count == 0 and len(self.counts) >= MAX_RATE_LIMIT_ENTRIES
        ):
            return ceil((window + 1) * 60 - now)
        self.counts[address] = count + 1
        return 0


class DynamoRateLimiter:
    def __init__(self, table: str):
        self.table = table
        self.client = boto3.client(
            "dynamodb",
            config=Config(
                connect_timeout=1, read_timeout=2, retries={"total_max_attempts": 1}
            ),
        )

    async def retry_after(self, address: str) -> int:
        now = time()
        window = int(now // 60)
        end = (window + 1) * 60
        address_hash = sha256(address.encode()).hexdigest()
        try:
            await asyncio.to_thread(
                self.client.update_item,
                TableName=self.table,
                Key={"bucket": {"S": f"{window}:{address_hash}"}},
                UpdateExpression="SET expires_at = :expires ADD #count :one",
                ConditionExpression="attribute_not_exists(#count) OR #count < :limit",
                ExpressionAttributeNames={"#count": "count"},
                ExpressionAttributeValues={
                    ":expires": {"N": str(end)},
                    ":one": {"N": "1"},
                    ":limit": {"N": str(REQUESTS_PER_MINUTE)},
                },
            )
        except self.client.exceptions.ConditionalCheckFailedException:
            return max(1, ceil(end - time()))
        return 0


def client_address(request: Request) -> str:
    address = request.client.host if request.client else "unknown"
    if (
        os.getenv("AWS_LAMBDA_FUNCTION_NAME")
        and address == "127.0.0.1"
        and "aws.event" not in request.scope
    ):
        # The Lambda Web Adapter replaces this header and connects over loopback.
        try:
            context = json.loads(request.headers.get("x-amzn-request-context", ""))
            return str(ip_address(context["http"]["sourceIp"]))
        except (ValueError, KeyError, TypeError):
            return "unknown"
    return address


def chat_response(status: int, message: str, retry: int = 0) -> JSONResponse:
    headers = {"Cache-Control": "no-store"}
    if retry:
        headers["Retry-After"] = str(retry)
    return JSONResponse(
        {"reply" if status == 200 else "error": message},
        status_code=status,
        headers=headers,
    )


@router.post("/api/chat")
async def chat_api(request: Request):
    media_type = request.headers.get("content-type", "").split(";", 1)[0].strip()
    if media_type.lower() != "application/json":
        return chat_response(415, "Send your message as JSON.")

    try:
        async with asyncio.timeout(REQUEST_TIMEOUT):
            body = await read_body(request.stream(), MAX_REQUEST_BYTES)
        transcript = Transcript.model_validate_json(body)
    except BodyTooLarge:
        return chat_response(413, "This conversation is too large to send.")
    except TimeoutError:
        return chat_response(408, "The request took too long to arrive.")
    except (ValidationError, ClientDisconnect):
        return chat_response(400, "Your chat message could not be read.")

    state = request.app.state
    try:
        retry = await state.chat_limiter.retry_after(client_address(request))
    except (BotoCoreError, ClientError):
        logger.warning("chat_rate_limit_unavailable")
        return chat_response(503, UNAVAILABLE)
    if retry:
        return chat_response(429, THROTTLED, retry=retry)

    start = monotonic()
    try:
        result = await state.agent.invoke(transcript)
    except AgentError as exc:
        logger.warning(
            "chat_agent_failure status=%d latency_ms=%d",
            exc.status,
            (monotonic() - start) * 1000,
        )
        return chat_response(exc.status, UNAVAILABLE)
    logger.info("chat_agent_success latency_ms=%d", (monotonic() - start) * 1000)
    return chat_response(200, result.reply)
