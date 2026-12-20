// Run against a local Worker with the same compiled fixtures as mobile-flows.cjs.
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium, webkit } = require(process.env.SCENE_PLAYWRIGHT_PATH || "playwright");
const { fixture, noOverflow, origin } = require("./mobile-flows.cjs");
const lib = name => require(path.resolve(process.argv[2], "lib", name + ".js"));
const { applyOperations, emptyLibrary } = lib("library-state");
const { consentKey, policyVersion } = lib("privacy-consent");
const games = require("../lib/game-catalogue.json");
const remote = {
  id: "igdb-992201", name: "Remote cover", source: "igdb", genre: "Adventure",
  platforms: ["ps5"], summary: "", released: true, checked: "2026-12-20",
  sourceUrl: "https://www.igdb.com/games/test-cover",
  image: "https://images.igdb.com/igdb/image/upload/t_cover_big/testcover.jpg",
};

async function check(engine) {
  const browser = await engine.launch(engine === webkit
    ? { executablePath: webkit.executablePath() }
    : { executablePath: process.env.SCENE_CHROMIUM, args: ["--no-sandbox", "--disable-gpu"] });
  try {
    const f = await fixture({ newContext: opts => browser.newContext({ ...opts, deviceScaleFactor: 2 }) }, true);
    const p = f.page;
    const errors = [], requests = [];
    p.on("pageerror", e => errors.push(e.message));
    await p.addInitScript(([key, version]) => localStorage.setItem(key,
      JSON.stringify({ version, savedAt: Date.now(), performance: false })), [consentKey, policyVersion]);
    if (engine === webkit && origin.startsWith("http:")) {
      await p.route(origin + "/", async route => {
        const response = await route.fetch(), headers = response.headers();
        const key = "content-security-policy";
        if (headers[key]) headers[key] = headers[key].replace(/upgrade-insecure-requests/g, "");
        await route.fulfill({ response, headers });
      });
    }
    // Neither the CDN nor an account is contacted.
    await p.route("https://images.igdb.com/**", route => {
      const url = route.request().url();
      requests.push(url);
      return url === remote.image
        ? route.fulfill({ path: "public/games/split-fiction-cover.jpg", contentType: "image/jpeg" })
        : route.fulfill({ status: 404 });
    });
    await p.route("**/games/split-fiction.webp", r => r.fulfill({ status: 404 }));
    await p.route("**/games/astro-bot.webp", r => r.fulfill({ status: 404 }));
    const ids = ["mario-kart-world", "split-fiction", "astro-bot", "stardew-valley", "wolverine"];
    f.document = applyOperations(emptyLibrary(), [
      { type: "onboard", value: true }, { type: "gaming", value: true },
      ...ids.map(id => ({ type: "game-status", id, value: "playing" })),
      { type: "game-status", id: remote.id, game: remote, value: "later" },
      { type: "game-status", id: "igdb-992202", game: { ...remote, id: "igdb-992202", name: "No cover", image: "" }, value: "later" },
    ]);
    const click = (scope, name) => scope.getByRole("button", { name, exact: true }).first().click();
    const nav = name => click(p.locator("nav:visible"), name);
    await p.goto(origin);
    await p.locator(".cinema-shelf").waitFor();
    const hero = p.locator(".cinema-art .cinema-poster img");
    await hero.evaluate(img => img.decode());
    assert.equal(await hero.getAttribute("loading"), "eager");
    assert.equal(await hero.evaluate(img => img.clientWidth), await p.locator(".cinema-art").evaluate(el => el.clientWidth));
    await nav("Library");
    const grid = p.locator(".cover-grid").first();
    await grid.locator('.game-placeholder').getByText("ASTRO BOT").waitFor();
    await grid.locator('img[src="/games/split-fiction-cover.jpg"]').evaluate(el => el.decode());
    assert.equal(await grid.locator('[data-game-art=logo]').evaluate(el => getComputedStyle(el).objectFit), "contain");
    // Translated rectangles can round a 44px button down to 43.99997px in Chromium.
    // Measure after both the page and Library panel have finished entering.
    await p.waitForFunction(() => [...document.querySelectorAll("main, .library-panel")]
      .every(el => !el.getAnimations().length), null, { timeout: 3000 });
    for (const width of [320, 390, 768, 1440]) {
      await p.setViewportSize({ width, height: 844 });
      const cards = await grid.locator(".progress-entry").evaluateAll(nodes => nodes.map(n => {
        const frame = n.querySelector(".scene-thumbnail").getBoundingClientRect();
        const cover = n.querySelector("[data-game-art]").getBoundingClientRect();
        const action = n.querySelector(".row-action").getBoundingClientRect();
        return Math.abs(frame.width * .8 - frame.height) < 1 && frame.bottom <= action.top &&
          action.width >= 44 && action.height >= 44 && ["top", "bottom", "left", "right"].every(k => Math.abs(frame[k]-cover[k]) < 1);
      }));
      assert.equal(cards.length, ids.length);
      assert(cards.every(Boolean), "Card geometry at " + width);
      await noOverflow(p);
    }
    await p.setViewportSize({ width: 390, height: 844 });
    await click(p.locator('[aria-label="Library view"]'), "Saved");
    await grid.locator(".game-placeholder").getByText("No cover").waitFor();
    await grid.scrollIntoViewIfNeeded();
    await p.waitForFunction(url => [...document.querySelectorAll(".cover-grid img")].some(i =>
      i.currentSrc === url && i.complete && i.naturalWidth > 0), remote.image);
    assert(requests.some(url => url.includes("t_cover_big_2x/")));
    assert(requests.length <= 3, "Bounded high-density fallback");
    await nav("Search");
    await click(p.locator(".scene-browse:visible"), "Games");
    const more = p.getByRole("button", { name: "Load more games", exact: true });
    await p.locator(".game-card").first().waitFor();
    for (let n = 0; n < games.length && await more.isVisible(); n++) await more.click();
    const covers = p.locator(".game-card .game-cover");
    assert.equal(await covers.count(), games.length + 2);
    // An error can replace an img while a decode is pending. Wait on the final
    // elements, including lazy covers below the viewport and any retried 1x image.
    await p.waitForFunction(() => {
      const images = [...document.querySelectorAll(".game-card .game-cover img")];
      for (const img of images) if (img.loading !== "eager") img.loading = "eager";
      return images.every(img => img.complete && img.naturalWidth > 0);
    });
    await covers.locator('img[src="/games/split-fiction-cover.jpg"]').evaluate(el => el.decode());
    await covers.locator('.game-placeholder').getByText("ASTRO BOT").waitFor();
    assert.equal(await covers.locator(".game-placeholder").count(), 2);
    assert(await covers.evaluateAll(nodes => nodes.every(card => {
      const img = card.querySelector("img");
      return Math.abs(card.clientWidth * .8 - card.clientHeight) < 1 &&
        (!img || (img.complete && img.naturalWidth && getComputedStyle(img).objectFit === (img.dataset.gameArt === "logo" ? "contain" : "cover")));
    })));
    await click(p.locator(".game-card"), "Game details for Hades II");
    await p.locator('.media-dialog .hero-print img[src="/games/hades-ii-cover.jpg"]').waitFor();
    assert.equal(f.writes, 0);
    assert.deepEqual(errors, []);
    console.log("PASS", engine.name(), "game artwork, cover geometry, remote and local fallbacks, no writes");
  } finally { await browser.close(); }
}

(async () => {
  await check(chromium);
  if (process.env.SCENE_TEST_WEBKIT) await check(webkit);
})().catch(error => { console.error(error); process.exitCode = 1; });
