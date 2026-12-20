import { expect, test } from "@playwright/test";
test("household overview and decision workspace", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Household overview" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Review offer" }).click();
  await expect(
    page.getByText("Willow Grove Early Learning").first(),
  ).toBeVisible();
  await page.getByRole("link", { name: /^Offers(?: \d+)?$/ }).click();
  await page.getByRole("link", { name: "Compare offers" }).click();
  await expect(
    page.getByRole("heading", { name: "Decision workspace" }),
  ).toBeVisible();
});
test("navigation and application views", async ({ page }) => {
  await page.goto("/waitlists");
  await page.getByLabel("Application view").selectOption("Kanban");
  await expect(
    page.getByRole("heading", { name: "Applications" }),
  ).toBeVisible();
  await page.getByLabel("Application view").selectOption("Timeline");
  await page.getByLabel("Application view").selectOption("Table");
  await expect(page.getByRole("table")).toBeVisible();
});
test("mobile navigation", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("link", { name: "Children", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Child profiles" }),
  ).toBeVisible();
});
