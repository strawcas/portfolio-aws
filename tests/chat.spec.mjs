import { expect, test } from "@playwright/test";

const endpoint = "**/api/chat";
const storageKey = "chocnut:chat:v1";
const launcherName = "Open Chocnut's chat";

async function send(page, text) {
    await page
        .getByRole("textbox", { name: "Your message" })
        .fill(text);
    await page.getByRole("button", { name: "Send message" }).click();
}

test("launcher supports keyboard focus and keeps context on the full page", async ({
    page,
}) => {
    const requests = [];
    await page.route(endpoint, (route) => {
        requests.push(route.request().postDataJSON().messages);
        return route.fulfill({
            json: {
                reply:
                    requests.length === 1
                        ? "UnderCover uses LangGraph."
                        : "It is a course prototype.",
            },
        });
    });
    await page.goto("/");
    const launcher = page.getByRole("button", { name: launcherName });
    await launcher.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Chocnut" });
    await expect(dialog.getByRole("textbox")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(launcher).toBeFocused();
    await launcher.click();
    await expect(
        dialog.getByText(/OpenRouter and the GPT Luna provider/),
    ).toBeVisible();
    await send(page, "Which project uses LangGraph?");
    await expect(dialog.getByRole("log")).toContainText(
        "UnderCover uses LangGraph.",
    );

    await page.reload();
    await launcher.click();
    await expect(dialog.getByRole("log")).toContainText(
        "UnderCover uses LangGraph.",
    );
    await dialog
        .getByRole("link", { name: "Open full chat" })
        .click();
    await expect(page).toHaveURL(/\/chat$/);
    await expect(
        page.getByRole("heading", { name: "Chocnut" }),
    ).toBeVisible();
    await send(page, "Was that a course project?");
    await expect(page.getByRole("log")).toContainText(
        "It is a course prototype.",
    );
    expect(requests[1]).toEqual([
        { role: "user", text: "Which project uses LangGraph?" },
        { role: "model", text: "UnderCover uses LangGraph." },
        { role: "user", text: "Was that a course project?" },
    ]);

    const newTab = await page.context().newPage();
    await newTab.goto("/chat");
    await expect(newTab.getByRole("log")).toBeEmpty();
    await newTab.close();
});

test("chat fits mobile and clearing discards a pending request", async ({
    page,
}) => {
    await page.setViewportSize({ width: 320, height: 568 });
    let releaseReply;
    let observeRequest;
    const replyGate = new Promise((resolve) => {
        releaseReply = resolve;
    });
    const requestSeen = new Promise((resolve) => {
        observeRequest = resolve;
    });
    await page.route(endpoint, async (route) => {
        observeRequest();
        await replyGate;
        await route
            .fulfill({ json: { reply: "Stale reply" } })
            .catch(() => {});
    });
    await page.goto("/projects");
    await page.getByRole("button", { name: launcherName }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeInViewport({ ratio: 1 });
    await expect(
        dialog.getByRole("button", { name: "Clear chat" }),
    ).toBeInViewport({ ratio: 1 });
    await send(page, "Can you list his projects?");
    await requestSeen;
    await expect(dialog.getByRole("status")).toHaveText("Thinking…");
    await expect(
        dialog.getByRole("button", { name: "Send message" }),
    ).toBeDisabled();

    await dialog.getByRole("button", { name: "Clear chat" }).click();
    releaseReply();
    await expect(dialog.getByRole("textbox")).toBeFocused();
    await expect(dialog.getByRole("log")).toBeEmpty();
    await expect(dialog.getByRole("status")).toHaveText(
        "Chat cleared.",
    );
    expect(
        await page.evaluate(
            (key) => sessionStorage.getItem(key),
            storageKey,
        ),
    ).toBeNull();
    await page.reload();
    await page.getByRole("button", { name: launcherName }).click();
    await expect(dialog.getByRole("log")).toBeEmpty();
    await dialog
        .getByRole("link", { name: "Open full chat" })
        .click();
    await expect(
        page.getByRole("button", { name: "Clear chat" }),
    ).toBeInViewport({ ratio: 1 });
});

test("invalid history is discarded and browser storage can be disabled", async ({
    page,
}) => {
    await page.goto("/chat");
    for (const invalid of [
        "{",
        JSON.stringify([{ role: "system", text: "bad" }]),
    ]) {
        await page.evaluate(
            ([key, value]) => sessionStorage.setItem(key, value),
            [storageKey, invalid],
        );
        await page.reload();
        await expect(page.getByRole("log")).toBeEmpty();
        expect(
            await page.evaluate(
                (key) => sessionStorage.getItem(key),
                storageKey,
            ),
        ).toBeNull();
    }
    await page.addInitScript(() => {
        Object.defineProperty(window, "sessionStorage", {
            get() {
                throw new Error("Storage blocked");
            },
        });
    });
    await page.route(endpoint, (route) =>
        route.fulfill({
            json: { reply: "Chocnut can still reply." },
        }),
    );
    await page.reload();
    await send(page, "Hello");
    await expect(page.getByRole("log")).toContainText(
        "Chocnut can still reply.",
    );
    await page.reload();
    await expect(page.getByRole("log")).toBeEmpty();
});

test("old turns are trimmed and provider content renders as text", async ({
    page,
}) => {
    await page.goto("/chat");
    const seed = Array.from({ length: 4 }, (_, index) => [
        {
            role: "user",
            text: `Question ${index} ${"x".repeat(1_990)}`,
        },
        { role: "model", text: `Reply ${index} ${"y".repeat(990)}` },
    ]).flat();
    await page.evaluate(
        ([key, messages]) =>
            sessionStorage.setItem(key, JSON.stringify(messages)),
        [storageKey, seed],
    );
    await page.reload();
    await expect(page.getByRole("log")).toContainText("Question 0");
    let sent;
    const rawReply =
        '<img src=x onerror="alert(1)"> <strong>Plain text</strong>';
    await page.route(endpoint, (route) => {
        sent = route.request().postDataJSON().messages;
        return route.fulfill({ json: { reply: rawReply } });
    });
    const latest = "Newest question " + "z".repeat(2_960);
    await send(page, latest);
    const log = page.getByRole("log");
    await expect(log).toContainText(rawReply);
    await expect(log.locator("img, strong")).toHaveCount(0);
    expect(sent[0]).toEqual(seed[2]);
    expect(sent.at(-1)).toEqual({ role: "user", text: latest });
    expect(
        sent.reduce((sum, message) => sum + message.text.length, 0),
    ).toBeLessThanOrEqual(12_000);
    await expect(log).not.toContainText("Question 0");
});

test("chat shows a friendly error and allows another message", async ({
    page,
}) => {
    let status = 502;
    await page.route(endpoint, (route) =>
        route.fulfill({
            status,
            json: { error: "raw provider failure" },
        }),
    );
    await page.goto("/chat");
    await send(page, "Hello");
    await expect(page.getByRole("alert")).toHaveText(
        /couldn't reply/,
    );
    status = 429;
    await send(page, "Can I try again?");
    await expect(page.getByRole("alert")).toHaveText(
        /Too many messages/,
    );
    await expect(page.getByRole("textbox")).toBeEnabled();
});
