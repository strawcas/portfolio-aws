import asyncio
import base64
import json

import pytest

from backend import chat
from backend.lambda_handler import handler


@pytest.fixture(scope="module", autouse=True)
def lambda_event_loop():
    # Mangum's synchronous Lambda handler expects an event loop on its thread.
    with asyncio.Runner() as runner:
        runner.get_loop()
        yield


def event(path, *, headers=None, method="GET", body=None, source_ip="203.0.113.11"):
    host = "example.lambda-url.us-east-1.on.aws"
    return {
        "version": "2.0",
        "routeKey": "$default",
        "rawPath": path,
        "rawQueryString": "",
        "headers": {"host": host, "x-forwarded-proto": "https", **(headers or {})},
        "requestContext": {
            "domainName": host,
            "http": {"method": method, "path": path, "sourceIp": source_ip},
        },
        "isBase64Encoded": False,
        "body": body,
    }


@pytest.mark.parametrize("path", ["/healthz", "/", "/projects", "/chat", "/sphere", "/testing"])
def test_function_url_serves_portfolio(path):
    response = handler(event(path), {})
    assert response["statusCode"] == 200


def test_function_url_serves_binary_audio_ranges():
    response = handler(event("/song.mp3", headers={"range": "bytes=0-1023"}), {})
    assert response["statusCode"] == 206
    assert response["isBase64Encoded"]
    assert len(base64.b64decode(response["body"])) == 1024


def test_function_url_quota_uses_event_source_ip(monkeypatch):
    addresses = []

    class Quota:
        def __init__(self, table):
            assert table == "staging"

        async def retry_after(self, address):
            addresses.append(address)
            return 59

    monkeypatch.setenv("CHAT_RATE_LIMIT_TABLE", "staging")
    monkeypatch.setenv("AWS_LAMBDA_FUNCTION_NAME", "portfolio-web-zip-staging")
    monkeypatch.setattr(chat, "DynamoRateLimiter", Quota)
    request = event(
        "/api/chat",
        headers={
            "content-type": "application/json",
            "x-forwarded-for": "198.51.100.7",
            "x-amzn-request-context": '{"http":{"sourceIp":"198.51.100.8"}}',
        },
        method="POST",
        body=json.dumps({"messages": [{"role": "user", "text": "Hello"}]}),
        source_ip="127.0.0.1",
    )
    response = handler(request, {})
    assert response["statusCode"] == 429
    assert response["headers"]["retry-after"] == "59"
    assert addresses == ["127.0.0.1"]
