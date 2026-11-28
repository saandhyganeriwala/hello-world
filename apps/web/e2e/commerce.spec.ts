import { test, expect } from "@playwright/test";
import fs from "node:fs";

test("mock checkout → verify → download zip; tampered link rejected", async ({ page, request }) => {
  await page.goto("/checkout");
  await page.getByLabel("Work email").fill("buyer@example.com");
  await page.getByLabel("Purchasing legal entity").fill("Example Media Pvt Ltd");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /Pay ₹/ }).click();
  const link = page.getByRole("link", { name: /Download the developer edition/ });
  await expect(link).toBeVisible();
  const href = (await link.getAttribute("href"))!;
  const url = new URL(href);
  const ok = await request.get(url.pathname + url.search);
  if (fs.existsSync("../../release/financial-decision-lab-developer-edition.zip")) {
    expect(ok.status()).toBe(200);
    expect(ok.headers()["content-type"]).toBe("application/zip");
  } else expect(ok.status()).toBe(503);
  const bad = await request.get(url.pathname + url.search.slice(0, -3) + "abc");
  expect(bad.status()).toBe(403);
});

test("server ignores a tampered amount", async ({ request }) => {
  const r = await request.post("/api/checkout/order", { data: { email: "a@b.co", entity: "X", amount: 100 } });
  const j = await r.json();
  expect(j.amount).toBe(11_80_000);
});
