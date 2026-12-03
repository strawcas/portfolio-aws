"""Run the JEV pilot or three paced held-out passes against live OpenRouter."""

import argparse
import io
import json
import logging
import os
import subprocess
import sys
import tarfile
from contextlib import ExitStack, asynccontextmanager
from math import isfinite
from pathlib import Path
from tempfile import TemporaryDirectory
from time import monotonic, sleep

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = Path(__file__).resolve()
# Ten turns per minute per local FastAPI process.
TURN_INTERVAL = 6.1


def load_cases(stage):
    from portfolio_shared.chat import Transcript

    name = "dev" if stage == "pilot" else "heldout"
    path = SCRIPT.with_name(f"jev_{name}_cases.json")
    cases = json.loads(path.read_text(encoding="utf-8"))
    assert len({case["id"] for case in cases}) == len(cases)
    for case in cases:
        messages = [
            {
                "role": "user" if index % 2 == 0 else "model",
                "text": turn if isinstance(turn, str) else turn["text"] * turn["repeat"],
            }
            for index, turn in enumerate(case.pop("turns"))
        ]
        case["payload"] = Transcript(messages=messages).model_dump()
    return cases


def worker():
    # Each revision runs in its own process with the same installed libraries.
    sys.path.insert(0, str(Path.cwd()))
    from fastapi.testclient import TestClient
    from httpx2 import ASGITransport
    from langchain_core.callbacks import BaseCallbackHandler

    from agent.entrypoint import create_runtime, logger
    from agent.model import DEFAULT_MODEL, openrouter_model
    from backend.main import create_app

    calls = []
    judge = {}

    class ProviderUsage(BaseCallbackHandler):
        def on_llm_end(self, response, **_kwargs):
            message = response.generations[0][0].message
            usage = message.usage_metadata or {}
            cost = message.response_metadata.get("cost")
            calls.append({
                "input_tokens": usage.get("input_tokens"),
                "output_tokens": usage.get("output_tokens"),
                "cost": cost if type(cost) in (int, float) and isfinite(cost) else None,
            })

    class JudgeLog(logging.Handler):
        def emit(self, record):
            if record.msg.startswith("chocnut_judge "):
                outcome, reason, latency, input_tokens, output_tokens, *cost = record.args
                judge.update(outcome=outcome, reason=reason, latency_ms=latency)
                # Chat-based judges emit usage through the callback. Jev uses the SDK directly.
                if cost and input_tokens is not None and output_tokens is not None:
                    calls.append({
                        "input_tokens": input_tokens,
                        "output_tokens": output_tokens,
                        "cost": cost[0],
                    })

    @asynccontextmanager
    async def model_factory():
        async with openrouter_model() as model:
            if model is not None:
                model.callbacks = [ProviderUsage()]
            yield model

    logger.handlers = [JudgeLog()]
    logger.setLevel(logging.INFO)
    logger.propagate = False
    logging.getLogger("bedrock_agentcore.app").disabled = True

    runtime = create_runtime(model_factory)
    with TestClient(create_app(agent_transport=ASGITransport(app=runtime))) as web:
        configured_model = os.getenv("OPENROUTER_MODEL", "").strip() or DEFAULT_MODEL
        print(json.dumps({"model": configured_model}), flush=True)
        for line in sys.stdin:
            calls.clear()
            judge.clear()
            start = monotonic()
            response = web.post("/api/chat", json=json.loads(line))
            print(json.dumps({
                "status": response.status_code,
                "latency_ms": round((monotonic() - start) * 1000),
                "reply": response.json().get("reply"),
                "judge": judge,
                "usage": calls,
            }), flush=True)


def start_worker(stack, root):
    env = {
        **os.environ,
        "PYTHONUTF8": "1",
        "LANGSMITH_TRACING": "false",
        "PORTFOLIO_AGENT_MODE": "local",
    }
    env.pop("CHAT_RATE_LIMIT_TABLE", None)
    env.pop("AGENTCORE_LOCAL_URL", None)
    process = stack.enter_context(subprocess.Popen(
        [sys.executable, str(SCRIPT), "--worker"], cwd=root, env=env,
        stdin=subprocess.PIPE, stdout=subprocess.PIPE, encoding="utf-8",
    ))
    # Close stdin before waiting on the process during normal exit.
    stack.callback(process.stdin.close)
    return process


def evaluate(stage, baseline, output):
    def revision(ref):
        return subprocess.check_output(
            ["git", "rev-parse", "--verify", "--end-of-options", f"{ref}^{{commit}}"],
            cwd=ROOT, text=True,
        ).strip()

    cases = load_cases(stage)
    previous = revision(baseline)
    candidate = revision("HEAD")
    revision_paths = ("agent", "backend", "portfolio_shared", "data")
    if previous == candidate or subprocess.check_output(
        ["git", "status", "--porcelain", "--", *revision_paths], cwd=ROOT
    ):
        raise RuntimeError("Use distinct baseline and candidate commits with clean runtime files")
    passes = 1 if stage == "pilot" else 3
    if output.exists():
        raise FileExistsError(output)
    output.parent.mkdir(parents=True, exist_ok=True)
    with ExitStack() as stack:
        archive = subprocess.check_output([
            "git", "archive", previous, *revision_paths,
        ], cwd=ROOT)
        baseline_root = Path(stack.enter_context(TemporaryDirectory(prefix="jev-baseline-")))
        with tarfile.open(fileobj=io.BytesIO(archive)) as tar:
            tar.extractall(baseline_root, filter="data")
        (baseline_root / "public").mkdir()
        workers = {
            "baseline": start_worker(stack, baseline_root),
            "candidate": start_worker(stack, ROOT),
        }
        models = [json.loads(p.stdout.readline())["model"] for p in workers.values()]
        if models[0] != models[1]:
            raise RuntimeError("Both revisions must use the same model")

        last_turn = dict.fromkeys(workers, 0.0)

        def run_turn(version, payload):
            process = workers[version]
            delay = last_turn[version] + TURN_INTERVAL - monotonic()
            if delay > 0:
                sleep(delay)
            last_turn[version] = monotonic()
            process.stdin.write(json.dumps(payload) + "\n")
            process.stdin.flush()
            response = json.loads(process.stdout.readline())
            if response["status"] == 429:
                raise RuntimeError(f"Unexpected local quota response from {version}")
            return response

        warm_up = cases[0]["payload"]
        for version in workers:
            if run_turn(version, warm_up)["status"] != 200:
                raise RuntimeError(f"Warm-up failed for {version}")

        with output.open("x", encoding="utf-8") as results:
            metadata = {
                "baseline": previous, "candidate": candidate,
                "model": models[0], "stage": stage,
            }
            print(json.dumps(metadata), file=results, flush=True)
            for pass_index in range(passes):
                order = tuple(workers) if pass_index % 2 == 0 else tuple(reversed(workers))
                for index, case in enumerate(cases, start=1):
                    for version in order:
                        result = run_turn(version, case["payload"])
                        print(json.dumps({
                            "pass": pass_index + 1, "version": version, "id": case["id"],
                            "expected": case["decision"], "expected_reason": case["reason"],
                            **result,
                        }), file=results, flush=True)
                    print(f"Pass {pass_index + 1}/{passes}, pair {index}/{len(cases)}", flush=True)


if __name__ == "__main__":
    if sys.argv[1:] == ["--worker"]:
        worker()
    else:
        args = argparse.ArgumentParser(description=__doc__)
        args.add_argument("stage", choices=("pilot", "heldout"))
        args.add_argument("--baseline", required=True)
        args.add_argument("--output", type=Path, required=True)
        options = args.parse_args()
        evaluate(options.stage, options.baseline, options.output)
