import json
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

DATA = Path(__file__).resolve().parent.parent / "data"
LIMITS = json.loads((DATA / "chat-limits.json").read_text(encoding="utf-8"))
MAX_MESSAGES = LIMITS["messages"]
MAX_INPUT_CHARS = LIMITS["inputChars"]
MAX_REPLY_CHARS = LIMITS["replyChars"]
MAX_HISTORY_CHARS = LIMITS["historyChars"]
MAX_REQUEST_BYTES = LIMITS["requestBytes"]
MAX_AGENT_BYTES = 32 * 1024
MODEL_TIMEOUT = 20
AGENT_TIMEOUT = 25


class Message(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    role: Literal["user", "model"]
    text: str = Field(min_length=1, max_length=MAX_INPUT_CHARS)

    @field_validator("text")
    @classmethod
    def clean_text(cls, value: str) -> str:
        text = value.strip()
        if not text:
            raise ValueError("Empty message")
        text.encode("utf-8")
        return text


class Transcript(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    messages: list[Message] = Field(min_length=1, max_length=MAX_MESSAGES)

    @field_validator("messages")
    @classmethod
    def validate_history(cls, messages: list[Message]) -> list[Message]:
        if messages[-1].role != "user":
            raise ValueError("The latest message must be a question")
        if (
            any(
                message.role == "model" and len(message.text) > MAX_REPLY_CHARS
                for message in messages
            )
            or sum(len(message.text) for message in messages) > MAX_HISTORY_CHARS
        ):
            raise ValueError("Transcript too large")
        return messages


class Reply(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, str_strip_whitespace=True)

    reply: str = Field(min_length=1, max_length=MAX_REPLY_CHARS)

    @field_validator("reply")
    @classmethod
    def validate_encoding(cls, value: str) -> str:
        value.encode("utf-8")
        return value


class BodyTooLarge(ValueError):
    pass


async def read_body(chunks, limit: int) -> bytearray:
    body = bytearray()
    async for chunk in chunks:
        if len(body) + len(chunk) > limit:
            raise BodyTooLarge
        body.extend(chunk)
    return body
