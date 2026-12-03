import { expect, test } from "@playwright/test";

const launcherName = "Open Chocnut's chat";
const source = "https://github.com/strawcas/undercover";

async function send(chat, text) {
    await chat
        .getByRole("textbox", { name: "Your message" })
        .fill(text);
    await chat.getByRole("button", { name: "Send message" }).click();
}

test("browser sends both chat turns through FastAPI and the AgentCore SDK", async ({
    page,
}) => {
    test.setTimeout(60_000);
    test.skip(
        Boolean(process.env.PORTFOLIO_BASE_URL) &&
            !process.env.PORTFOLIO_CHAT_SMOKE,
        "Set PORTFOLIO_CHAT_SMOKE=1 to smoke-test the deployed site's configured agent.",
    );
    await page.goto("/");
    const launcher = page.getByRole("button", {
        name: launcherName,
    });
    await launcher.click();
    const dialog = page.getByRole("dialog", { name: "Chocnut" });
    await send(
        dialog,
        "Which project uses LangGraph? Search the portfolio catalog and give the source link.",
    );
    await expect(dialog.getByRole("log")).toContainText(source, {
        timeout: 26_000,
    });

    await send(
        dialog,
        "Was that a course project? Look up the project details.",
    );
    const replies = dialog
        .getByRole("log")
        .locator('[data-role="model"]');
    await expect(replies).toHaveCount(2, { timeout: 26_000 });
    await expect(replies.last()).toContainText(/course/i);

    await page.reload();
    await launcher.click();
    await expect(replies).toHaveCount(2);
});

for (const { path, label, viewport } of [
    {
        path: "/",
        label: "desktop launcher",
        viewport: { width: 1280, height: 800 },
    },
    {
        path: "/projects",
        label: "mobile launcher",
        viewport: { width: 390, height: 844 },
    },
]) {
    test(`clarification, redirect, and grounded reply in the ${label}`, async ({
        page,
    }) => {
        test.skip(
            Boolean(process.env.PORTFOLIO_BASE_URL),
            "Uses the local stub agent.",
        );
        await page.setViewportSize(viewport);
        await page.goto(path);
        await page
            .getByRole("button", { name: launcherName })
            .click();
        const chat = page.getByRole("dialog", { name: "Chocnut" });
        const log = chat.getByRole("log");
        const replies = log.locator('[data-role="model"]');

        await send(chat, "Was that a course project?");
        await expect(replies).toHaveCount(1);
        await expect(replies.last()).toHaveText(
            "Chocnut: Which part of Joseph's portfolio are you asking about?",
        );

        await send(chat, "What is math?");
        await expect(replies).toHaveCount(2);
        await expect(replies.last()).toHaveText(
            "Chocnut: I can help with Joseph's portfolio. Ask me about his projects, skills, experience, or how to contact him.",
        );

        await send(
            chat,
            "How did Joseph use LangGraph in UnderCover?",
        );
        await expect(replies).toHaveCount(3);
        await expect(replies.last()).toContainText(
            "UnderCover uses LangGraph",
        );
        await expect(replies.last()).toContainText(source);
        await expect(log.locator('[data-role="user"]')).toHaveCount(
            3,
        );
        await expect(chat.getByRole("alert")).toBeEmpty();
    });
}
