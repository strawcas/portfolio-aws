import { expect, test } from "@playwright/test";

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
    await page
        .getByRole("button", { name: "Open Chocnut's chat" })
        .click();
    const dialog = page.getByRole("dialog", { name: "Chocnut" });
    const send = async (text) => {
        await page
            .getByRole("textbox", { name: "Your message" })
            .fill(text);
        await page
            .getByRole("button", { name: "Send message" })
            .click();
    };
    await send(
        "Which project uses LangGraph? Search the portfolio catalog and give the source link.",
    );
    const source = "https://github.com/strawcas/undercover";
    await expect(dialog.getByRole("log")).toContainText(source, {
        timeout: 26_000,
    });

    await dialog
        .getByRole("link", { name: "Open full chat" })
        .click();
    await expect(page.getByRole("log")).toContainText(source);
    await send(
        "Was that a course project? Look up the project details.",
    );
    const replies = page
        .getByRole("log")
        .locator('[data-role="model"]');
    await expect(replies).toHaveCount(2, { timeout: 26_000 });
    await expect(replies.last()).toContainText(/course/i);

    await page.reload();
    await expect(replies).toHaveCount(2);
    await page.getByRole("button", { name: "Clear chat" }).click();
    await expect(page.getByRole("log")).toBeEmpty();
});
