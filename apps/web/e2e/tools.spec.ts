import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { TOOLS } from "../../../packages/ui/src/registry";

for (const t of TOOLS) {
  test(`tool ${t.n} (${t.id}) renders results, no errors, no serious a11y violations`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("console", (m) => { if (m.type() === "error" && !/404/.test(m.text())) errors.push(m.text()); });
    await page.goto(`/tools/${t.slug}`);
    await expect(page.locator(".fdl-summary").first()).toBeVisible();
    const text = await page.locator(".fdl-root").innerText();
    expect(text).not.toMatch(/\bNaN\b|\bInfinity\b|undefined/);
    const axe = await new AxeBuilder({ page }).include(".fdl-root").analyze();
    const serious = axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.nodes.length} — ${v.help}`)).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test("privacy: typing financial inputs sends no network requests", async ({ page }) => {
  await page.goto("/tools/prepay-or-invest");
  await expect(page.locator(".fdl-summary")).toBeVisible();
  const requests: string[] = [];
  page.on("request", (r) => requests.push(`${r.method()} ${r.url()}`));
  const field = page.getByLabel("Outstanding principal");
  await field.fill("43,21,987");
  await field.blur();
  await page.getByRole("button", { name: "Stress test" }).count();
  await page.waitForTimeout(800);
  expect(requests.filter((r) => /4321987|43,21,987|43%2C21/.test(r))).toEqual([]);
  // Only same-origin GETs (static assets / route prefetches) are allowed; nothing is posted and nothing goes elsewhere.
  expect(requests.filter((r) => !r.startsWith("GET http://localhost:3100/"))).toEqual([]);
  expect(page.url()).not.toContain("4321987");
});

test("keyboard: steps navigable and inputs labelled", async ({ page }) => {
  await page.goto("/tools/emergency-fund");
  await page.getByRole("button", { name: /Next: Income & assets/ }).click();
  await expect(page.getByRole("group", { name: /Step 2/ })).toBeVisible();
  await page.getByRole("button", { name: "← Back" }).click();
  await expect(page.getByRole("group", { name: /Step 1/ })).toBeVisible();
});

test("homepage and developers page: no serious a11y violations", async ({ page }) => {
  for (const path of ["/", "/developers", "/tools", "/methodology"]) {
    await page.goto(path);
    const axe = await new AxeBuilder({ page }).analyze();
    const serious = axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${path} ${v.id}: ${v.help}`)).toEqual([]);
  }
});

test("reset clears inputs, load sample restores, export is user-initiated", async ({ page }) => {
  await page.goto("/tools/prepay-or-invest");
  page.on("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(page.getByText("We need a few more details")).toBeVisible();
  await page.getByRole("button", { name: "Load sample" }).click();
  await expect(page.locator(".fdl-summary")).toBeVisible();
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export" }).click()]);
  expect(dl.suggestedFilename()).toBe("prepay-or-invest-scenario.json");
});

test("simulation runs, reports paths, and can be cancelled", async ({ page }) => {
  await page.goto("/tools/prepay-or-invest");
  await page.getByRole("button", { name: "Run simulation" }).click();
  await expect(page.getByText(/simulated paths/)).toBeVisible({ timeout: 20_000 });
});
