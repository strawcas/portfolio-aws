import { existsSync } from "node:fs";
import { concurrently } from "concurrently";

const webUrl = "http://127.0.0.1:8000";
const agentUrl = "http://127.0.0.1:8080/invocations";
const uvRun = "uv run --locked --extra agent";
const envFile = existsSync(".env") ? " --env-file .env" : "";

const { result } = concurrently(
    [
        {
            name: "chocnut",
            command: `${uvRun}${envFile} python -m runtime.main`,
            env: { AGENTCORE_HOST: "127.0.0.1" },
        },
        {
            name: "backend",
            command: `${uvRun} uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload`,
            env: {
                PORTFOLIO_AGENT_MODE: "local",
                AGENTCORE_LOCAL_URL: agentUrl,
            },
        },
        {
            name: "frontend",
            command:
                "node node_modules/vite/bin/vite.js --config frontend/vite.config.mjs {@}",
            env: { PORTFOLIO_WEB_URL: webUrl },
        },
    ],
    {
        additionalArguments: process.argv.slice(2),
        killOthersOn: ["failure", "success"],
    },
);

try {
    await result;
} catch {
    process.exitCode = 1;
}
