// Browser emulation with a local Worker and in-memory library only.
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium, webkit } = require(process.env.SCENE_PLAYWRIGHT_PATH || "playwright");
const { fixture, origin, noOverflow } = require("./mobile-flows.cjs");
const lib = name => require(path.resolve(process.argv[2], "lib", name + ".js"));
const { applyOperations } = lib("library-state");
const { consentKey, policyVersion } = lib("privacy-consent");
const names = ["Home", "Search", "Library", "Calendar"];

async function check(browser, gaming) {
  const f = await fixture(browser, true), page = f.page;
  f.document = applyOperations(f.document, [
    { type: "gaming", value: gaming }, { type: "theme", value: "electric-yellow" },
  ]);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(([key, version]) => localStorage.setItem(key,
    JSON.stringify({ version, performance: false, savedAt: Date.now() })), [consentKey, policyVersion]);
  if (process.env.SCENE_TEST_WEBKIT && origin.startsWith("http:")) {
    // Local HTTP only. WebKit upgrades loopback asset URLs when this directive is present.
    await page.route(origin + "/", async r => {
      const response = await r.fetch(), headers = response.headers();
      const key = "content-security-policy";
      if (headers[key]) headers[key] = headers[key].replace(/upgrade-insecure-requests/g, "");
      return r.fulfill({ response, headers });
    });
  }
  await page.goto(origin);
  await page.locator("main .scene-hub").waitFor();
  const nav = page.getByRole("navigation", { name: "Mobile navigation", exact: true });
  const buttons = nav.locator("button"), current = nav.locator('[aria-current="page"]');
  const track = nav.locator(".scene-nav-track");
  const select = name => nav.getByRole("button", { name, exact: true }).tap();
  const running = () => page.evaluate(() => [
    document.querySelector("main").getAnimations().length,
    document.querySelector(".scene-nav-track").getAnimations().length,
  ]);
  const geometry = () => buttons.evaluateAll(nodes => nodes.map(b => {
    const box = b.getBoundingClientRect(), label = b.querySelector("span").getBoundingClientRect();
    return [box.x, box.y, box.width, box.height, label.y, label.bottom <= box.bottom && label.width <= box.width];
  }));
  assert.equal(await nav.locator("img").count(), 0);
  assert.equal(await nav.locator("button > svg").count(), 4);
  assert.deepEqual(await buttons.allTextContents(), names);
  await page.evaluate(() => document.fonts.ready);

  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const before = await geometry();
    for (const [, , w, h, , fits] of before) assert(w >= 44 && h >= 50 && fits);
    for (const [i, name] of names.entries()) {
      await page.evaluate(t => document.documentElement.dataset.theme = t, ["cinema", "pearl", "electric-yellow", "halloween"][i]);
      await select(name);
      assert.equal(await current.innerText(), name);
      assert.deepEqual(await running(), [0, 0]);
      const mark = await track.evaluate(el => el.getBoundingClientRect().toJSON()), tab = await current.evaluate(el => el.getBoundingClientRect().toJSON());
      assert(Math.abs(mark.x + mark.width / 2 - tab.x - tab.width / 2) < 1, JSON.stringify({width,name,mark,tab}));
      assert.deepEqual(await geometry(), before);
      await noOverflow(page);
    }
    await page.evaluate(() => document.documentElement.style.fontSize = "24px");
    assert((await geometry()).every(r => r[5]));
    await noOverflow(page);
    await page.evaluate(() => document.documentElement.style.fontSize = "");
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.evaluate(() => {
    window.mainElement = document.querySelector("main");
    document.querySelectorAll(".mobile-nav button")[0].click();
  });
  assert.deepEqual(await running(), [1, 1]);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForFunction(() => !document.querySelector("main").getAnimations().length);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  for (const i of [1, 3, 2, 0, 1]) {
    await buttons.nth(i).evaluate(b => b.click());
    assert.equal(await current.innerText(), names[i]);
    assert((await running()).every(n => n <= 1));
  }
  await page.waitForFunction(() => !document.querySelector("main").getAnimations().length &&
    !document.querySelector(".scene-nav-track").getAnimations().length, null, { timeout: 3000 });
  assert.deepEqual(await running(), [0, 0]);
  assert(await page.evaluate(() => window.mainElement === document.querySelector("main")));
  await select("Search");
  assert(await page.locator("#search").evaluate(el => document.activeElement === el));
  assert.deepEqual(await running(), [0, 0]);
  await page.locator("#search").blur();
  await buttons.first().focus();
  await page.keyboard.press("Tab");
  assert(await current.evaluate(b => b.matches(":focus-visible") && getComputedStyle(b).outlineStyle !== "none"));
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  assert.equal(await current.innerText(), "Library");
  assert(await current.evaluate(b => document.activeElement === b));
  await page.setViewportSize({ width: 1440, height: 900 });
  assert.equal(await nav.isVisible(), false);
  const desktop = page.locator("nav.desktop-nav");
  assert.equal(await desktop.locator("img, .scene-nav-track").count(), 0);
  assert.equal(await desktop.getByRole("button", { name: "Gaming", exact: true }).count(), Number(gaming));
  await desktop.getByRole("button", { name: "Calendar", exact: true }).click();
  assert.equal(await page.locator("main").evaluate(el => el.getAnimations().length), 0);
  assert.equal(f.writes, 0);
  assert.deepEqual(errors, []);
  await f.context.close();
}

(async () => {
  const browser = process.env.SCENE_TEST_WEBKIT
    ? await webkit.launch({ executablePath: webkit.executablePath() })
    : await chromium.launch({ executablePath: process.env.SCENE_CHROMIUM, args: ["--no-sandbox", "--disable-gpu", "--no-proxy-server"] });
  try {
    for (const gaming of [true, false]) await check(browser, gaming);
    console.log("PASS navigation, stable touch targets, focus, rapid switching, reduced motion, themes, desktop and zero writes");
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
