// Use the compiled modules and browser fixture described in mobile-flows.cjs.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fixture, origin, noOverflow } from "./mobile-flows.cjs";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.SCENE_PLAYWRIGHT_PATH || "playwright");
const browser = await chromium.launch({
  executablePath: process.env.SCENE_CHROMIUM || "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox"],
});

try {
  const { page } = await fixture(browser, true);
  const menu = page.locator(".account-index");
  const country = page.locator("#settings-region select");
  async function checkLayout() {
    await noOverflow(page);
    for (const panel of await page.locator(".account-index:visible, .account-detail:visible").all()) {
      assert.ok(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
    }
  }

  await page.goto(origin);
  const consent = page.getByRole("button", { name: "Essential only" });
  if (await consent.isVisible()) await consent.click();
  await page.getByRole("button", { name: "Your Scene account and settings" }).click();
  await menu.waitFor();
  assert.equal(await menu.locator("#settings-owner-link").count(), 0);
  await page.locator("#settings-region-link").click();
  await menu.waitFor({ state: "hidden" });
  await country.selectOption("US");
  await page.locator("#settings-region").getByText("Hulu", { exact: true }).first().waitFor();
  assert.equal(await country.inputValue(), "US");
  await checkLayout();

  await page.setViewportSize({ width: 1280, height: 830 });
  await menu.locator('#settings-region-link[aria-current="page"]').waitFor();
  assert.equal(await page.locator(".account-back").count(), 0);
  const hulu = page.locator("#settings-region label").filter({ hasText: "Hulu" }).first();
  const count = page.locator(".account-services-title [role=status]");
  const previous = parseInt(await count.innerText(), 10);
  await hulu.locator("input").check();
  assert.equal(await count.innerText(), (previous + 1) + " selected");
  await checkLayout();

  await page.locator("#settings-appearance-link").press("Enter");
  await page.locator("#settings-appearance:focus").waitFor();
  await page.keyboard.press("Tab");
  await page.locator("#settings-appearance input:focus").waitFor();
  await page.setViewportSize({ width: 320, height: 680 });
  await page.locator(".account-back").waitFor();
  assert.ok(await page.locator("#settings-appearance").isVisible());
  await checkLayout();
  await page.locator(".account-back").click();
  await page.locator("#settings-appearance-link:focus").waitFor();
  await checkLayout();
  await page.keyboard.press("Escape");
  await page.locator(".account-modal[open]").waitFor({ state: "hidden" });
  console.log("PASS responsive Account, region and service changes, owner visibility and keyboard navigation");
} finally {
  await browser.close();
}
