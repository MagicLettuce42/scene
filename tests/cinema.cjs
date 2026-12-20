// Run against a local Worker with the compiled fixtures used by mobile-flows.cjs.
const assert = require("node:assert/strict");
const path = require("node:path");
const { fixture, origin, noOverflow } = require("./mobile-flows.cjs");
const { chromium } = require(process.env.SCENE_PLAYWRIGHT_PATH || "playwright");
const lib = (n) => require(path.resolve(process.argv[2], "lib", n + ".js"));
const { titles } = lib("catalogue");
const { emptyLibrary, applyOperations, titleKey } = lib("library-state");
const { localDay } = lib("scene-shelf");

async function checkPhoneClose(button) {
  await button.waitFor();
  const metrics = await button.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const icon = el.querySelector("svg").getBoundingClientRect();
    const win = el.closest("dialog").getBoundingClientRect();
    return {
      width: box.width, height: box.height,
      dx: icon.x + icon.width / 2 - box.x - box.width / 2,
      dy: icon.y + icon.height / 2 - box.y - box.height / 2,
      top: box.top - win.top, right: win.right - box.right,
    };
  });
  assert.equal(metrics.width, 44);
  assert.equal(metrics.height, 44);
  assert(Math.abs(metrics.dx) <= 1 && Math.abs(metrics.dy) <= 1, "X centred in its tap target");
  assert(Math.abs(metrics.top - 10) <= 1 && Math.abs(metrics.right - 10) <= 1, "Consistent top-right inset");
}
const now = new Date(),
  today = localDay(now);
const previous = localDay(new Date(now.getFullYear(), now.getMonth() - 1, 20));
const [series, other, hidden] = titles
  .slice(0, 3)
  .map((t, i) => ({ ...t, id: "tmdb-tv-" + (i + 1), tmdbId: i + 1, poster: origin + t.poster }));
series.backdrop = origin + "/posters/film-dune-2020.jpg";
other.name = "A title long enough to test alignment and wrapping at every screen size";
other.backdrop = origin + "/missing-still.jpg";
other.poster = origin + "/missing-poster.jpg";
const ops = [
  { type: "onboard", value: true },
  { type: "theme", value: "daylight" },
  { type: "service", key: "netflix", value: true },
  { type: "gaming", value: true },
  { type: "episode", title: series, season: 1, episodes: [1], value: true },
  { type: "episode", title: other, season: 1, episodes: [1], value: true },
  { type: "title", title: series, fields: { liked: true } },
  { type: "title", title: hidden, fields: { liked: true, hidden: true } },
  { type: "game-status", id: "cyberpunk-2077", value: "playing" },
];
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.SCENE_CHROMIUM,
    args: ["--no-sandbox", "--disable-gpu", "--no-proxy-server"],
  });
  const f = await fixture(browser, true),
    p = f.page,
    errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const b = (name) => p.getByRole("button", { name, exact: true });
  const sizes = async (name) => {
    for (const width of [320, 390, 768, 1024, 1440, 390]) {
      await p.setViewportSize({ width, height: 850 });
      await noOverflow(p);
      if (process.env.SCENE_CAPTURES && [390, 1440].includes(width))
        await p.screenshot({ path: path.join(process.env.SCENE_CAPTURES, "live-" + name + width + ".png") });
    }
  };
  try {
    await p.emulateMedia({ reducedMotion: "reduce" });
    f.document = {
      ...applyOperations(emptyLibrary(), ops),
      history: [previous, today].map((day, i) => ({
        day,
        id: "test-" + i,
        at: Date.parse(day + "T10:00:00"),
        kind: "episodes",
        amount: i ? 1 : 3,
        key: "screen:" + titleKey(series),
      })),
    };
    let broken = 0;
    await p.route("**/missing-*.jpg", (r) => {
      broken++;
      return r.abort();
    });
    await p.goto(origin);
    await p.locator(".cinema-stage").waitFor();
    if (await b("Essential only").isVisible()) await b("Essential only").click();
    await p.locator(".cinema-still").waitFor();
    await b("Mark episode watched").waitFor();
    await sizes("home");
    assert.equal(await p.locator(".daylight-header .account-pass").isVisible(), false);
    // Installed iOS apps may report a separate status bar or a non-zero inset.
    // Give the system a solid top edge and reserve the inset exactly once.
    const header = p.locator(".daylight-header");
    const baseHeight = (await header.boundingBox()).height;
    const cdp = await f.context.newCDPSession(p);
    await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 59 } });
    assert.equal((await header.boundingBox()).height, baseHeight + 59);
    await p.evaluate(() => window.scrollTo({ top: 160, behavior: "instant" }));
    assert(await p.evaluate(() => window.scrollY > 0));
    assert.equal((await header.boundingBox()).y, 0);
    assert(await header.evaluate((el) => {
      const style = getComputedStyle(el);
      return el.offsetWidth === innerWidth && style.backgroundColor === getComputedStyle(document.body).backgroundColor
        && style.backdropFilter === "none" && el.querySelector(".brand").getBoundingClientRect().top >= 59;
    }), "Artwork must stay behind an opaque full-width header");
    await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: {} });
    await cdp.detach();
    await p.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await b("Go to " + other.name).click();
    await p.locator(".cinema-poster .poster-fallback").waitFor();
    await sizes("fallback");
    assert(broken <= 5, "Failed images must not cause a request loop");
    await b("Go to " + other.name).press("ArrowRight");
    assert.equal(await b("Go to Severance").getAttribute("aria-pressed"), "true");
    const stage = p.locator(".cinema-stage");
    const bounds = await stage.boundingBox();
    await p.mouse.move(bounds.x + 200, bounds.y + 95);
    await p.mouse.down();
    await p.mouse.move(bounds.x + 80, bounds.y + 95, { steps: 5 });
    await p.mouse.up();
    await p.locator('.cinema-rail button[aria-pressed="true"]').filter({ hasText: "Cyberpunk 2077" }).waitFor();
    assert.equal(await p.locator("dialog[open]").count(), 0, "Swiping must not open the title");
    await b("Update game status").waitFor();
    await b("Customise home").click();
    await checkPhoneClose(b("Close"));
    await b("List").click();
    await b("Done").click();
    await p.locator(".scene-shelf-list").waitFor();
    await p.locator(".mobile-nav").getByRole("button", { name: "Library" }).click();
    await b("Show library as list").waitFor();
    await p.locator(".cover-grid .progress-track").first().waitFor();
    await sizes("books");
    await b("Show library as list").click();
    await p.locator(".library-columns").waitFor();
    await b("Show library as grid").click();
    await b("Your Scene account and settings").click();
    await p.locator("#settings-profile-link").click();
    const profile = p.locator(".personal-profile");
    await profile.getByText("Severance", { exact: true }).first().waitFor();
    assert.equal(await profile.locator(".profile-art button").count(), 1);
    assert.equal(await profile.locator(".profile-activity i[data-active=true]").count(), 1);
    await b("Previous month").click();
    assert.equal(await profile.locator(".profile-stats b").nth(1).innerText(), "3");
    await b("Next month").click();
    assert.equal(await profile.locator(".profile-stats b").nth(1).innerText(), "1");
    await sizes("profile");
    await checkPhoneClose(b("Close dialog"));
    await profile.getByRole("button", { name: "Open Severance" }).click();
    await profile.waitFor({ state: "hidden" });
    await p.locator(".title-modal[open]").waitFor();
    await checkPhoneClose(b("Close dialog"));
    // A saved title without a backdrop should fill the home card before any tap.
    const shelf = await fixture(browser, true);
    const savedSeries = { ...series, backdrop: null, checked: new Date().toISOString() };
    shelf.document = applyOperations(emptyLibrary(), [
      { type: "onboard", value: true },
      { type: "title", title: savedSeries, fields: { saved: true } },
    ]);
    const wide = origin + "/fixture-still.svg";
    await shelf.page.route(wide, (route) => route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="780" height="439"><rect width="780" height="439" fill="teal"/></svg>',
    }));
    await shelf.page.route((url) => url.pathname === "/api/title/tmdb-tv-1", (route) =>
      route.fulfill({ json: { title: { ...savedSeries, backdrop: wide } } }));
    await shelf.page.goto(origin);
    const art = shelf.page.locator('.cinema-shelf[aria-label="From your library"] .cinema-art');
    const still = art.locator(".cinema-still");
    await still.waitFor();
    assert.equal(await still.getAttribute("src"), wide);
    await still.evaluate((image) => image.decode());
    assert.equal(await art.locator(".cinema-poster").count(), 0);
    assert.equal(await shelf.page.locator(".title-modal[open]").count(), 0);
    assert.equal(shelf.document.entries[titleKey(savedSeries)].title.backdrop, null);
    await shelf.context.close();
    const empty = await fixture(browser, true);
    empty.document = applyOperations(emptyLibrary(), [
      { type: "onboard", value: true },
      { type: "theme", value: "midnight" },
      { type: "history", action: "pause" },
    ]);
    const quiet = empty.page;
    await quiet.goto(origin);
    const accept = quiet.getByRole("button", { name: "Essential only" });
    await quiet.locator(".mobile-nav").waitFor();
    if (await accept.isVisible()) await accept.click();
    await quiet.getByRole("button", { name: "Your Scene account and settings" }).click();
    await quiet.locator("#settings-profile-link").click();
    await quiet.getByText(/Activity history is paused/).waitFor();
    assert.equal(await quiet.locator(".profile-stats").count(), 0);
    assert.equal(await quiet.locator(".profile-art").count(), 0);
    await quiet.getByText("No activity logged this month.").waitFor();
    await noOverflow(quiet);
    await quiet.getByRole("button", { name: "Close dialog" }).click();
    const pass = quiet.locator(".daylight-header .account-pass");
    const shortcut = quiet.locator(".daylight-header .daylight-settings");
    assert.ok(await shortcut.isVisible(), "Phones retain the account shortcut");
    for (const width of [801, 1024, 1440]) {
      await quiet.setViewportSize({ width, height: 850 });
      await pass.getByText("Synced", { exact: true }).waitFor();
      assert.ok(await shortcut.isHidden(), "The profile card replaces the desktop cog");
      const nav = quiet.locator(".desktop-nav button, .daylight-header .daylight-updates-button");
      assert.ok(await nav.evaluateAll(buttons => buttons.length > 0 && buttons.every(button =>
        button.getBoundingClientRect().height >= 44)), "Desktop navigation has 44px targets");
      assert.equal(await pass.locator(".account-name strong").innerText(), "QA Fixture");
      assert.equal(await pass.locator(".account-name > span").innerText(), "Member");
      assert(await pass.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), "Card fits the sidebar");
    }
    const sync = quiet.waitForResponse((r) =>
      new URL(r.url()).pathname === "/api/library" && r.request().method() === "GET");
    await pass.getByRole("button", { name: "Sync now" }).click();
    await sync;
    await pass.getByRole("button", { name: /Edit profile/ }).click();
    await quiet.locator("#settings-profile .personal-profile").waitFor();
    assert.equal(await quiet.locator("#settings-profile-link").count(), 1);
    await quiet.locator("#settings-appearance-link").click();
    const saved = quiet.waitForResponse((r) =>
      new URL(r.url()).pathname === "/api/library" && r.request().method() === "POST" &&
      r.request().postDataJSON().operations.some((op) => op.type === "theme" && op.value === "electric-yellow"));
    await quiet.locator("#settings-appearance .theme-option").filter({ hasText: "Electric Yellow" }).click();
    // The settings dialog can lock the root layout. Verify both the active theme and its visible selection.
    await quiet.locator('html[data-theme="electric-yellow"] #settings-appearance .theme-option.selected')
      .filter({ hasText: "Electric Yellow" }).waitFor();
    assert((await saved).ok());
    assert.equal(empty.document.preferences.theme, "electric-yellow");
    await noOverflow(quiet);
    await empty.context.close();
    assert.deepEqual(errors, []);
    console.log(
      "PASS Cinema, touch and keyboard controls, broken artwork fallback, long titles, list and grid, profile dates and hidden favourites across 320–1440px.",
    );
  } catch (e) {
    console.error((await p.locator("body").innerText()).slice(0, 480));
    throw e;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
