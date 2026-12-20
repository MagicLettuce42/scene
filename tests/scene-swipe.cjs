// SCENE_QA_ORIGIN points to a local Worker. No account, library operations or live recommendations.
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require(process.env.SCENE_PLAYWRIGHT_PATH || "playwright");
const { consentKey, policyVersion } = require(path.resolve(process.argv[2], "lib/privacy-consent.js"));
const origin = process.env.SCENE_QA_ORIGIN || "http://127.0.0.1:5173";
const url = origin + "/swipe-preview";
const button = (p, name) => p.getByRole("button", { name, exact: true });

async function exercise(page, touch) {
  const click = name => button(page, name).click();
  const title = () => page.locator(".swipe-pick h1").innerText();
  const pick = page.locator(".swipe-pick");
  const sheet = page.locator("dialog[open]");
  const drag = async (dx, dy) => {
    const { width, height } = page.viewportSize(), x = width / 2, y = height * .44;
    if (touch) {
      const send = (type, points) => touch.send("Input.dispatchTouchEvent", { type, touchPoints: points });
      await send("touchStart", [{ x, y }]);
      await send("touchMove", [{ x: x + dx, y: y + dy }]);
      await send("touchEnd", []);
    } else {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx, y + dy, { steps: 6 });
      await page.mouse.up();
    }
  };
  await pick.waitFor();
  await page.waitForFunction(() => document.querySelector(".sw-still")?.complete);
  const first = await title();
  assert.equal(first, "Dune");
  await drag(20, 6);
  await drag(-100, 105);
  assert.equal(await title(), first);
  await drag(0, -116);
  await sheet.getByRole("heading", { name: first }).waitFor();
  await page.keyboard.press("ArrowRight");
  await click("Close");
  assert.equal(await title(), first);
  await drag(121, 2);
  await page.locator(".sw-reason").filter({ hasText: "Because you saved Dune" }).waitFor();
  await click("Session, 1 saved");
  await sheet.getByText("Saved", { exact: true }).waitFor();
  await click("Undo last");
  assert.equal(await title(), first);
  await drag(-122, 0);
  assert.equal(await title(), "Severance");
  await click("Undo");
  await click("Watched");
  await click("Session, 0 saved");
  await sheet.getByText("Watched", { exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await click("Undo");

  await click("Filters");
  await page.keyboard.press("ArrowLeft");
  await sheet.getByLabel(/Runtime/).selectOption("30");
  assert(await button(page, "Show picks").isDisabled());
  await click("Clear filters");
  await click("An adventure");
  await sheet.getByLabel("Genre").selectOption("Adventure");
  await sheet.getByLabel(/Runtime/).selectOption("180");
  await sheet.getByLabel("Streaming service").selectOption("now");
  await click("Show picks");
  assert.equal(await title(), first);
  await page.keyboard.press("ArrowUp");
  await sheet.waitFor();
  await page.keyboard.press("Escape");
  await page.keyboard.press("ArrowRight");
  await page.getByText("No more matches").waitFor();
  await click("Clear filters");
  assert.notEqual(await title(), first);
  await click("Undo");
  assert.equal(await title(), first);
  assert.equal(await page.locator(".sw-progress span").innerText(), "1 / 1");
  await click("Filters");
  await click("Clear filters");
  await click("Show picks");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowRight");
  assert.equal(await title(), "Severance");
  await click("Undo");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.keyboard.press("ArrowLeft");
  assert.equal(await pick.evaluate(el => el.getAnimations({ subtree: true }).length), 0);
  await click("Undo");
  assert.equal(await title(), first);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
}

async function test() {
  const browser = await chromium.launch({
    executablePath: process.env.SCENE_CHROMIUM, args: ["--no-sandbox", "--disable-gpu", "--no-proxy-server"],
  });
  try {
    for (const mobile of [true, false]) {
      const viewport = mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 };
      const page = await browser.newPage({ viewport, hasTouch: mobile, isMobile: mobile, serviceWorkers: "block" });
      page.setDefaultTimeout(7000);
      const issues = [];
      page.on("pageerror", error => issues.push(error.message));
      await page.addInitScript(([key, version]) => localStorage.setItem(key,
        JSON.stringify({ version, savedAt: Date.now(), performance: false })), [consentKey, policyVersion]);
      await page.route("**/*", async route => {
        const request = route.request(), parsed = new URL(request.url());
        if (parsed.origin !== origin || request.method() !== "GET" || parsed.pathname.startsWith("/api/library")) {
          issues.push(request.method() + " " + parsed.pathname);
          return route.abort();
        }
        return route.continue();
      });
      await page.goto(url);
      await exercise(page, mobile ? await page.context().newCDPSession(page) : null);
      await page.route("**/posters/**", route => route.abort());
      await page.reload();
      await page.locator(".swipe-fallback").waitFor();
      assert(await button(page, "Save").isEnabled());
      await button(page, "Dismiss").click();
      await page.locator(".swipe-pick h1").filter({ hasText: "Severance" }).waitFor();
      assert.deepEqual(issues, []);
      console.log("PASS Scene Swipe", mobile ? "touch" : "desktop", "filters, gestures, shortcuts, Undo, fallback, reduced motion and isolation");
      await page.close();
    }
  } finally { await browser.close(); }
}
if (require.main === module) test().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { exercise };
