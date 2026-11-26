import { mkdir, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const [baseURL, label] = process.argv.slice(2);
if (!baseURL || !/^[a-z0-9-]+$/.test(label ?? "")) {
    throw new Error(
        "Usage: node e2e/capture-portfolio.mjs <base-url> <label>",
    );
}
const output = join(".portfolio-checks", label);
const results = {};
const browser = await chromium.launch({
    channel: process.env.PORTFOLIO_BROWSER_CHANNEL || undefined,
    args: ["--enable-unsafe-swiftshader"],
});

try {
    await mkdir(output, { recursive: true });
    const page = await browser.newPage({
        baseURL,
        reducedMotion: "reduce",
        colorScheme: "dark",
    });
    page.setDefaultNavigationTimeout(90000);
    for (const route of [
        "/",
        "/projects",
        "/chat",
        "/sphere",
        "/testing",
    ]) {
        await page.setViewportSize({ width: 1440, height: 900 });
        const response = await page.goto(route);
        await page.evaluate(() =>
            document.fonts.ready.then(() => true),
        );
        results[route] = {
            status: response.status(),
            ...(await page.evaluate(() => ({
                title: document.title,
                description:
                    document.querySelector("meta[name=description]")
                        ?.content ?? null,
                headings: [
                    ...document.querySelectorAll("h1, h2, h3, h4"),
                ].map((heading) => [
                    heading.tagName.toLowerCase(),
                    heading.id,
                    heading.innerText.replace(/\s+/g, " ").trim(),
                ]),
                sectionIds: [
                    ...document.querySelectorAll("section[id]"),
                ].map(({ id }) => id),
                audio: [
                    ...document.querySelectorAll("audio[src]"),
                ].map((element) => element.getAttribute("src")),
                fonts: performance
                    .getEntriesByType("resource")
                    .map((entry) => new URL(entry.name).pathname)
                    .filter((pathname) =>
                        pathname.endsWith(".woff2"),
                    ),
                fragmentLinks: [
                    ...new Set(
                        [
                            ...document.querySelectorAll(
                                'a[href*="#"]',
                            ),
                        ].map((a) => a.getAttribute("href")),
                    ),
                ],
                icons: [
                    ...document.querySelectorAll('link[rel="icon"]'),
                ].map((icon) => icon.getAttribute("href")),
                links: [
                    ...new Set(
                        [...document.querySelectorAll("a[href]")].map(
                            (link) => link.getAttribute("href"),
                        ),
                    ),
                ],
            }))),
        };
    }
    results.assets = [...(await readdir("public"))];
    for (const width of [1440, 768, 390, 320]) {
        await page.setViewportSize({ width, height: 900 });
        for (const [route, name] of [
            ["/", "home"],
            ["/projects", "projects"],
            ["/chat", "chat"],
        ]) {
            await page.goto(route);
            await page.evaluate(async () => {
                await document.fonts.ready;
                await Promise.all(
                    [...document.images].map((image) => {
                        image.loading = "eager";
                        return image.decode().catch(() => {});
                    }),
                );
            });
            const screenshot = (region, fullPage = false) =>
                page.screenshot({
                    path: join(
                        output,
                        `${name}-${width}-${region}.png`,
                    ),
                    fullPage,
                    animations: "disabled",
                });
            await screenshot("page", true);
            if (route === "/") {
                await screenshot("hero");
                await page.evaluate(() =>
                    window.scrollTo({
                        top: document.documentElement.scrollHeight,
                        behavior: "instant",
                    }),
                );
                if (width >= 768) {
                    await page
                        .getByRole("navigation", {
                            name: "Floating navigation",
                        })
                        .waitFor();
                }
                await screenshot("footer");
                await page.evaluate(() =>
                    window.scrollTo({ top: 0, behavior: "instant" }),
                );
                const launcher = page
                    .getByRole("button", {
                        name: /open .+chat|chat with/i,
                    })
                    .first();
                if (await launcher.isVisible()) {
                    await launcher.click();
                    await screenshot("open-chat");
                }
            } else if (route === "/projects") {
                const disclosure = page.locator("details").first();
                if (await disclosure.count()) {
                    await disclosure.locator("summary").click();
                    await disclosure.screenshot({
                        path: join(
                            output,
                            `${name}-${width}-disclosure.png`,
                        ),
                    });
                }
            }
        }
    }
    await writeFile(
        join(output, "inventory.json"),
        JSON.stringify(results, null, 2) + "\n",
    );
} finally {
    await browser.close();
}
