import { defineConfig } from "@playwright/test";

const deployedURL = process.env.PORTFOLIO_BASE_URL;
const webURL = "http://127.0.0.1:18000";
const agentURL = "http://127.0.0.1:18080";

export default defineConfig({
    testDir: "./e2e",
    webServer: deployedURL
        ? undefined
        : [
              {
                  command:
                      "uv run --locked --extra agent uvicorn tests.stub_runtime:app --host 127.0.0.1 --port 18080",
                  url: agentURL + "/ping",
                  env: {
                      OPENROUTER_API_KEY: "",
                      LANGSMITH_TRACING: "false",
                  },
              },
              {
                  command:
                      "uv run --locked --extra agent uvicorn backend.main:app --host 127.0.0.1 --port 18000",
                  url: webURL + "/healthz",
                  env: {
                      PORTFOLIO_AGENT_MODE: "local",
                      AGENTCORE_LOCAL_URL: agentURL + "/invocations",
                      AWS_ACCESS_KEY_ID: "",
                      AWS_SECRET_ACCESS_KEY: "",
                      AWS_SESSION_TOKEN: "",
                      AWS_EC2_METADATA_DISABLED: "true",
                  },
              },
          ],
    use: {
        baseURL: deployedURL ?? webURL,
        channel: process.env.PORTFOLIO_BROWSER_CHANNEL || undefined,
        launchOptions: { args: ["--enable-unsafe-swiftshader"] },
    },
});
