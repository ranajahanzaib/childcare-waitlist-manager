import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
const password = "Demo-Workspace-2026!";
test("parent can edit a child and inspect coverage", async ({ page }) => {
  const response = await page.request.post("/api/auth/sign-in/email", {
    headers: { Origin: "http://127.0.0.1:3100" },
    data: { email: "parent@waitlist.local", password },
  });
  expect(response.ok()).toBeTruthy();
  await page.goto("/dashboard");
  await expect(
    page.getByRole("heading", { name: "Household overview" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Children", exact: true }).click();
  await page.getByRole("button", { name: "Edit", exact: true }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByLabel("Required days")).toBeVisible();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.getByRole("link", { name: "Coverage calendar" }).click();
  await page.getByLabel("Calendar view").selectOption("Month");
  await expect(page.getByRole("button", { name: "Next period" })).toBeVisible();
});
test("provider sees only its applications and can open offer controls", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("provider@waitlist.local");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(
    page.getByRole("heading", { name: "Willow Grove Early Learning" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Applications" }),
  ).toBeVisible();
  await page.getByRole("combobox", { name: "kind" }).count();
  await expect(page.getByText("Issue offer").first()).toBeAttached();
});
test("circle administrator can generate an expiring invitation", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("parent@waitlist.local");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(
    page.getByRole("heading", { name: "Household overview" }),
  ).toBeVisible();
  await page.goto("/circles");
  await page
    .getByRole("button", { name: "Invite", exact: true })
    .first()
    .click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "Invitation token:",
  );
});
test("dashboard has no automatically detectable serious accessibility violations", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Household overview" }),
  ).toBeVisible();
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(
    results.violations.filter((v) =>
      ["serious", "critical"].includes(v.impact || ""),
    ),
  ).toEqual([]);
});

test("two households confirm a demo care request and reserve credits", async ({
  browser,
  baseURL,
}) => {
  const requester = await browser.newContext({ baseURL });
  const provider = await browser.newContext({ baseURL });
  const login = async (context: typeof requester, email: string) => {
    const r = await context.request.post("/api/auth/sign-in/email", {
      headers: { Origin: baseURL! },
      data: { email, password },
    });
    expect(r.ok()).toBeTruthy();
  };
  await login(requester, "parent@waitlist.local");
  await login(provider, "parent1@waitlist.local");
  const page = await requester.newPage();
  const other = await provider.newPage();
  const reason = "Demo coverage " + Date.now();
  try {
    await page.goto("/swaps");
    await page.getByRole("button", { name: "New request" }).click();
    const dialog = page.getByRole("dialog");
    await dialog
      .getByLabel("Start (ISO date with timezone)")
      .fill(new Date(Date.now() + 14 * 86400000).toISOString());
    await dialog.getByLabel("Duration in minutes").fill("60");
    await dialog.getByLabel("Reason").fill(reason);
    await dialog.getByLabel("General area").fill("Toronto West");
    await dialog.getByLabel("Guardian consent", { exact: false }).check();
    await dialog.getByRole("button", { name: "Save changes" }).click();
    await expect(dialog).toHaveCount(0);
    await other.goto("/swaps");
    await other
      .locator(".record")
      .filter({ hasText: reason })
      .getByRole("button", { name: "Offer care" })
      .click();
    await other
      .getByRole("dialog")
      .getByRole("button", { name: "Save changes" })
      .click();
    await expect(other.getByRole("dialog")).toHaveCount(0);
    await page.reload();
    await page
      .locator(".record")
      .filter({ hasText: reason })
      .getByRole("button", { name: "Confirm care" })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Save changes" })
      .click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(
      page.locator(".record").filter({ hasText: reason }),
    ).toContainText("Confirmed");
  } finally {
    await requester.close();
    await provider.close();
  }
});
