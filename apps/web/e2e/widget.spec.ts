import { test, expect } from "@playwright/test";
import path from "node:path";

test("standalone widget works offline, isolated from hostile host CSS, two instances", async ({ browser }) => {
  const ctx = await browser.newContext({ offline: true });
  const page = await ctx.newPage();
  const external: string[] = [];
  page.on("request", (r) => { if (!r.url().startsWith("file:")) external.push(r.url()); });
  await page.goto("file://" + path.resolve(__dirname, "../../../packages/widgets/examples/html/index.html"));
  await page.waitForTimeout(800);
  const info = await page.evaluate(() => [...document.querySelectorAll("fdl-tool, #second")].map((e) => ({ shadow: !!e.shadowRoot, cards: e.shadowRoot?.querySelectorAll(".fdl-card").length ?? 0 })));
  expect(info).toEqual([{ shadow: true, cards: 3 }, { shadow: true, cards: 3 }]);
  expect(external).toEqual([]);
  await ctx.close();
});
