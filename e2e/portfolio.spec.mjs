import { expect, test } from "@playwright/test";
import { readdir } from "node:fs/promises";
import { extname } from "node:path";

const playerName = /The Night We Met by Lord Huron/;

test("all portfolio pages hydrate without errors or framework assets", async ({
    page,
}) => {
    const errors = [];
    const retiredRequests = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (request) => {
        if (new URL(request.url()).pathname.startsWith("/_next/")) {
            retiredRequests.push(request.url());
        }
    });
    for (const route of ["/", "/projects", "/sphere", "/testing"]) {
        await page.goto(route);
        await expect(
            page.getByRole("button", { name: playerName }),
        ).toBeVisible();
    }
    expect(errors).toEqual([]);
    expect(retiredRequests).toEqual([]);
});

test("the deployed URLs, font files, and audio range response are available", async ({
    request,
}) => {
    for (const route of [
        "/",
        "/projects",
        "/sphere",
        "/testing",
        "/healthz",
    ]) {
        await expect(await request.get(route)).toBeOK();
        await expect(await request.head(route)).toBeOK();
    }
    expect(await (await request.get("/healthz")).text()).toBe("ok");
    expect((await request.get("/missing")).status()).toBe(404);
    expect((await request.get("/chat")).status()).toBe(404);
    expect((await request.get("/_next/static/app.js")).status()).toBe(
        404,
    );
    expect((await request.get("/static/missing.css")).status()).toBe(
        404,
    );

    const mimeTypes = {
        ".gif": "image/gif",
        ".ico": "image/x-icon",
        ".jpg": "image/jpeg",
        ".mp3": "audio/mpeg",
        ".pdf": "application/pdf",
        ".png": "image/png",
    };
    const publicFiles = (
        await readdir("public", { withFileTypes: true })
    ).filter((file) => file.isFile());
    const assets = [
        ...publicFiles.map(({ name }) => name),
        "favicon.ico",
        "icon.png",
    ];
    for (const name of assets) {
        const mime = mimeTypes[extname(name)];
        if (!mime) continue;
        const response = await request.head(
            "/" + encodeURIComponent(name),
        );
        await expect(response).toBeOK();
        expect(response.headers()["content-type"]).toBe(mime);
    }
    for (const name of ["geist", "geist-mono", "montserrat"]) {
        const response = await request.head(
            `/static/fonts/${name}-latin-wght-normal.woff2`,
        );
        await expect(response).toBeOK();
        expect(response.headers()["content-type"]).toBe("font/woff2");
    }
    const audio = await request.get(
        "/" +
            encodeURIComponent(
                "Lord Huron - The Night We Met (Official Audio).mp3",
            ),
        {
            headers: { Range: "bytes=5-20" },
        },
    );
    expect(audio.status()).toBe(206);
    expect(audio.headers()["content-range"]).toMatch(
        /^bytes 5-20\/\d+$/,
    );
});

for (const width of [1440, 768, 390, 320]) {
    test(`main pages fit and clear the floating controls at ${width}px`, async ({
        page,
    }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.emulateMedia({ reducedMotion: "reduce" });

        for (const route of ["/", "/projects"]) {
            const fontResponses = [];
            const recordFont = (response) => {
                if (response.url().endsWith(".woff2"))
                    fontResponses.push(response);
            };
            page.on("response", recordFont);
            await page.goto(route);
            await page.evaluate(() =>
                document.fonts.ready.then(() => true),
            );
            expect(
                await page.evaluate(
                    () => document.documentElement.scrollWidth,
                ),
            ).toBe(width);
            const footerLink = page.locator("footer a").last();
            await footerLink.evaluate(() =>
                window.scrollTo(
                    0,
                    document.documentElement.scrollHeight,
                ),
            );
            await expect(footerLink).toBeInViewport({ ratio: 1 });
            const footer = await footerLink.boundingBox();
            const player = await page
                .getByRole("button", { name: playerName })
                .boundingBox();
            expect(footer.y + footer.height).toBeLessThan(player.y);
            if (route === "/" && width >= 768) {
                const floating = page.getByRole("navigation", {
                    name: "Floating navigation",
                });
                await expect(floating).toBeVisible();
                const navigation = await floating.boundingBox();
                expect(footer.y + footer.height).toBeLessThan(
                    navigation.y,
                );
            }
            for (const response of fontResponses) {
                expect([200, 304]).toContain(response.status());
                expect(new URL(response.url()).origin).toBe(
                    new URL(page.url()).origin,
                );
            }
            if (route === "/") {
                expect(
                    await page.evaluate(() =>
                        [...document.fonts]
                            .filter(
                                (font) => font.status === "loaded",
                            )
                            .map((font) =>
                                font.family.replaceAll('"', ""),
                            ),
                    ),
                ).toEqual(
                    expect.arrayContaining([
                        "Geist",
                        "Geist Mono",
                        "Montserrat",
                    ]),
                );
            }
            page.off("response", recordFont);
        }
    });
}

test("the mobile hero gives the name two lines and keeps its action in view", async ({
    page,
}) => {
    await page.emulateMedia({ reducedMotion: "reduce" });

    for (const [width, height] of [
        [320, 568],
        [390, 844],
    ]) {
        await page.setViewportSize({ width, height });
        await page.goto("/");
        await page.evaluate(() => document.fonts.ready.then(() => true));

        const name = page.locator("[data-hero-content] h1 > span").first();
        await expect(name).toHaveCSS("text-align", "left");
        const lineCount = await name.evaluate((element) => {
            const range = document.createRange();
            range.selectNodeContents(element);
            const lineTops = Array.from(range.getClientRects(), (rect) => rect.top);
            return new Set(lineTops).size;
        });
        expect(lineCount).toBe(2);

        const action = page.getByRole("link", { name: "Explore my work" });
        await expect(action).toBeInViewport({ ratio: 1 });
        const actionBounds = await action.boundingBox();
        const player = page.getByRole("button", { name: playerName });
        const playerBounds = await player.boundingBox();
        expect(actionBounds.y + actionBounds.height).toBeLessThan(
            playerBounds.y,
        );
    }
});

test("main navigation stays on one row as Education fits", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const nav = page.getByRole("navigation", { name: "Main navigation" });
    const education = nav.getByRole("link", { name: "EDUCATION" });

    for (const width of [320, 390, 420, 492, 493, 640, 685, 686, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await expect(education).toHaveCount(width < 493 ? 0 : 1);

        const bounds = await nav.boundingBox();
        const links = await nav.getByRole("link").evaluateAll((elements) =>
            elements.map((link) => {
                const { top, left, right } = link.getBoundingClientRect();
                return { top, left, right };
            }),
        );
        expect(new Set(links.map((link) => link.top)).size).toBe(1);
        for (const link of links) {
            expect(link.left).toBeGreaterThanOrEqual(bounds.x);
            expect(link.right).toBeLessThanOrEqual(bounds.x + bounds.width);
        }
    }
});

test("links and disclosures are keyboard operable with JavaScript disabled", async ({
    browser,
    baseURL,
}) => {
    const context = await browser.newContext({
        baseURL,
        javaScriptEnabled: false,
    });
    try {
        const page = await context.newPage();
        await page.goto("/");
        const explore = page.getByRole("link", {
            name: "Explore my work",
        });
        await explore.focus();
        await expect(explore).toBeFocused();
        expect(
            await explore.evaluate(
                (el) => getComputedStyle(el).outlineStyle,
            ),
        ).toBe("solid");
        await explore.press("Enter");
        await expect(page).toHaveURL(/#projects$/);
        const summary = page.locator("summary").first();
        await summary.press("Enter");
        await expect(page.locator("details").first()).toHaveAttribute(
            "open",
            "",
        );
        await page
            .getByRole("link", { name: "View all projects" })
            .press("Enter");
        await expect(
            page.getByRole("heading", { name: "All projects." }),
        ).toBeVisible();
        await page
            .getByRole("link", { name: "Let's talk" })
            .press("Enter");
        await expect(page).toHaveURL(/\/#contact$/);
    } finally {
        await context.close();
    }
});

test("the hero button, progress bar, and floating navigation respond to input", async ({
    page,
}) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const floating = page.getByRole("navigation", {
        name: "Floating navigation",
        includeHidden: true,
    });
    await expect(floating).toBeHidden();
    const zone = await page
        .locator("[data-magnetic-zone]")
        .boundingBox();
    const button = page.getByRole("link", {
        name: "Explore my work",
    });
    await page.mouse.move(
        zone.x + zone.width * 0.72,
        zone.y + zone.height * 0.5,
    );
    await expect
        .poll(() =>
            button.evaluate((el) => getComputedStyle(el).transform),
        )
        .toContain("matrix");
    await page.mouse.move(1, 1);
    await page.evaluate(() =>
        window.scrollTo({ top: 1500, behavior: "instant" }),
    );
    await expect(floating).toBeVisible();
    await expect
        .poll(() =>
            page
                .locator(".motion-progress")
                .evaluate(
                    (el) =>
                        new DOMMatrix(getComputedStyle(el).transform)
                            .a,
                ),
        )
        .toBeGreaterThan(0);
    await floating.getByRole("link", { name: "CONTACT" }).click();
    await expect(page).toHaveURL(/#contact$/);

    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect
        .poll(() =>
            page.evaluate(
                () =>
                    getComputedStyle(document.documentElement)
                        .scrollBehavior,
            ),
        )
        .toBe("auto");
    await expect(page.locator("[data-hero-content]")).toHaveCSS(
        "opacity",
        "1",
    );
    await expect(
        page
            .locator("[data-star-field] .shooting-star")
            .filter({ visible: true }),
    ).toHaveCount(0);
});

test("visitor-initiated audio loops, survives navigation and follows audio events", async ({
    page,
}) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const button = page.getByRole("button", { name: playerName });
    await expect(button).toHaveAttribute("aria-pressed", "false");
    const audio = page.locator("audio");
    await expect(audio).toHaveJSProperty("paused", true);
    await button.press("Enter");
    await expect(button).toHaveAttribute(
        "aria-label",
        "Pause The Night We Met by Lord Huron",
    );
    await expect
        .poll(() => audio.evaluate((element) => element.currentTime))
        .toBeGreaterThan(0);

    await audio.evaluate((element) => {
        window.originalTrack = element;
    });
    await page
        .getByRole("link", { name: "View all projects" })
        .click();
    await expect(page).toHaveTitle(
        "Projects | Joseph Gabriel Castro",
    );
    expect(
        await audio.evaluate(
            (element) =>
                element === window.originalTrack && !element.paused,
        ),
    ).toBe(true);
    await page.getByRole("link", { name: "Let's talk" }).click();
    await expect(page).toHaveURL(/\/#contact$/);
    await expect(page.locator("#contact")).toBeFocused();
    await page.goBack();
    await expect(
        page.getByRole("heading", { name: "All projects." }),
    ).toBeVisible();
    expect(
        await audio.evaluate(
            (element) =>
                element === window.originalTrack && !element.paused,
        ),
    ).toBe(true);

    await page.goForward();
    await expect(page).toHaveURL(/\/#contact$/);
    await expect(page.locator("#contact")).toBeFocused();
    expect(
        await audio.evaluate(
            (element) => element === window.originalTrack,
        ),
    ).toBe(true);

    await expect(audio).toHaveJSProperty("loop", true);
    await audio.evaluate((element) => {
        element.currentTime = element.duration - 0.2;
    });
    await expect
        .poll(() => audio.evaluate((element) => element.currentTime))
        .toBeLessThan(2);
    await expect(audio).toHaveJSProperty("paused", false);
    await button.click();
    await expect(audio).toHaveJSProperty("paused", true);
    await expect(button).toHaveAttribute("aria-pressed", "false");
});

test("the reduced-motion particle sphere renders and accepts drag and keyboard input", async ({
    page,
}) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/sphere");
    const canvas = page.locator("canvas");
    await expect(canvas).toBeVisible();
    const baseline = await canvas.screenshot();
    const { x, y } = await canvas.boundingBox();
    await page.mouse.move(x + 100, y + 150);
    await page.mouse.down();
    await page.mouse.move(x + 240, y + 150, { steps: 5 });
    await page.mouse.up();
    const rotated = await canvas.screenshot();
    expect(rotated.equals(baseline)).toBe(false);
    await canvas.focus();
    const focused = await canvas.screenshot();
    await canvas.press("ArrowRight");
    expect((await canvas.screenshot()).equals(focused)).toBe(false);
});

test("the homepage logo and stars render with JavaScript blocked", async ({
    page,
}) => {
    await page.route("**/*.js", (route) => route.abort());
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");

    const logo = page.getByAltText("Joseph Gabriel Castro logo");
    await expect(logo).toBeVisible();
    await expect(logo).toHaveAttribute(
        "src",
        /^data:image\/webp;base64,/,
    );
    expect(
        await logo.evaluate((image) => image.naturalWidth),
    ).toBeGreaterThan(0);

    const field = page.locator("[data-star-field]");
    expect(
        await field.evaluate(
            (element) =>
                getComputedStyle(element, "::before").backgroundImage,
        ),
    ).toContain("radial-gradient");
    const firstStar = field.locator(".shooting-star").first();
    await expect(firstStar).toHaveCSS(
        "animation-name",
        "shooting-star-flight",
    );
    await expect(firstStar).toHaveCSS("animation-delay", "-0.18s");
});

test("shooting stars animate and respect reduced motion", async ({
    page,
}) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/testing");
    const stars = page.locator("[data-star-field] .shooting-star");
    const isMoving = await stars.first().evaluate(async (star) => {
        const [flight] = star.getAnimations();
        if (!flight) return false;
        await flight.ready;
        const start = flight.currentTime;
        await new Promise((resolve) =>
            requestAnimationFrame(() =>
                requestAnimationFrame(resolve),
            ),
        );
        return flight.currentTime > start;
    });
    expect(isMoving).toBe(true);
    await page.emulateMedia({
        reducedMotion: "reduce",
        colorScheme: "light",
    });
    await expect(stars.filter({ visible: true })).toHaveCount(0);
    const stillStar = page.locator("main > .shooting-star");
    await expect(stillStar).toBeVisible();
    await expect(stillStar).toHaveCSS(
        "background-color",
        "rgb(40, 56, 90)",
    );
});
