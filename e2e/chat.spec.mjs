import { expect, test } from "@playwright/test";

const endpoint = "**/api/chat";
const storageKey = "chocnut:chat:v1";
const launcherName = "Open Chocnut's chat";

async function openChat(page) {
    await page.getByRole("button", { name: launcherName }).click();
}

async function send(page, text) {
    await page
        .getByRole("textbox", { name: "Your message" })
        .fill(text);
    await page.getByRole("button", { name: "Send message" }).click();
}

test("launcher supports keyboard focus and keeps context across pages", async ({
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
    await expect(dialog.getByText(/Chat history stays/)).toHaveCount(
        0,
    );
    await expect(
        dialog.getByRole("button", { name: /^Clear( chat)?$/i }),
    ).toHaveCount(0);
    await expect(
        dialog.getByRole("link", { name: /full chat/i }),
    ).toHaveCount(0);
    await send(page, "Which project uses LangGraph?");
    await expect(dialog.getByRole("log")).toContainText(
        "UnderCover uses LangGraph.",
    );

    await page.reload();
    await launcher.click();
    await expect(dialog.getByRole("log")).toContainText(
        "UnderCover uses LangGraph.",
    );
    await dialog.getByRole("button", { name: "Close chat" }).click();
    await page
        .getByRole("link", { name: "View all projects" })
        .click();
    await expect(page).toHaveURL(/\/projects$/);
    await openChat(page);
    await expect(dialog.getByRole("log")).toContainText(
        "UnderCover uses LangGraph.",
    );
    await send(page, "Was that a course project?");
    await expect(dialog.getByRole("log")).toContainText(
        "It is a course prototype.",
    );
    expect(requests[1]).toEqual([
        { role: "user", text: "Which project uses LangGraph?" },
        { role: "model", text: "UnderCover uses LangGraph." },
        { role: "user", text: "Was that a course project?" },
    ]);

    const newTab = await page.context().newPage();
    await newTab.goto("/projects");
    await openChat(newTab);
    await expect(newTab.getByRole("log")).toBeEmpty();
    await newTab.close();
});

test("mobile chat keeps the composer in view while waiting for a reply", async ({
    page,
}) => {
    await page.setViewportSize({ width: 320, height: 568 });
    let releaseReply;
    const replyGate = new Promise((resolve) => {
        releaseReply = resolve;
    });
    await page.route(endpoint, async (route) => {
        await replyGate;
        await route.fulfill({ json: { reply: "Here's a project." } });
    });
    await page.goto("/projects");
    await openChat(page);
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeInViewport({ ratio: 1 });
    const input = dialog.getByRole("textbox");
    const sendButton = dialog.getByRole("button", {
        name: "Send message",
    });
    const status = dialog.getByRole("status");
    try {
        await send(page, "Can you list his projects?");
        await expect(status).toHaveText("Thinking…");
        await expect(input).toBeInViewport({ ratio: 1 });
        await expect(sendButton).toBeInViewport({ ratio: 1 });
        await input.fill("Tell me about that project.");
        await expect(sendButton).toBeDisabled();
    } finally {
        releaseReply();
    }
    await expect(dialog.getByRole("log")).toContainText(
        "Here's a project.",
    );
    await expect(status).toBeEmpty();
    await expect(input).toBeFocused();
    await expect(sendButton).toBeEnabled();
});

test("invalid history is discarded and browser storage can be disabled", async ({
    page,
}) => {
    await page.goto("/");
    for (const invalid of [
        "{",
        JSON.stringify([{ role: "system", text: "bad" }]),
    ]) {
        await page.evaluate(
            ([key, value]) => sessionStorage.setItem(key, value),
            [storageKey, invalid],
        );
        await page.reload();
        await openChat(page);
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
    await openChat(page);
    await send(page, "Hello");
    await expect(page.getByRole("log")).toContainText(
        "Chocnut can still reply.",
    );
    await page.reload();
    await openChat(page);
    await expect(page.getByRole("log")).toBeEmpty();
});

test("old turns are trimmed and provider content renders as text", async ({
    page,
}) => {
    await page.goto("/");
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
    await openChat(page);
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
            json:
                status === 200
                    ? { reply: "UnderCover uses LangGraph." }
                    : { error: "raw provider failure" },
        }),
    );
    await page.goto("/");
    await openChat(page);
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
    status = 200;
    await send(page, "Which project uses LangGraph?");
    await expect(page.getByRole("log")).toContainText(
        "UnderCover uses LangGraph.",
    );
    await expect(page.getByRole("alert")).toBeEmpty();
});
