import { defineConfig } from "@playwright/test";

export default defineConfig({
    testDir: "./tests",
    use: {
        baseURL:
            process.env.PORTFOLIO_BASE_URL ?? "http://127.0.0.1:8000",
        channel: process.env.PORTFOLIO_BROWSER_CHANNEL || undefined,
        launchOptions: { args: ["--enable-unsafe-swiftshader"] },
    },
});
