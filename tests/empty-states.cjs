// Exercise transitions with the local Worker and isolated account fixtures.
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium, webkit } = require(process.env.SCENE_PLAYWRIGHT_PATH || "playwright");
const { fixture, origin, noOverflow } = require("./mobile-flows.cjs");
const lib = name => require(path.resolve(process.argv[2], "lib", name + ".js"));
const { emptyLibrary, applyOperations } = lib("library-state");
const { consentKey, policyVersion } = lib("privacy-consent");

async function run(engine) {
  const browser = await engine.launch(engine === webkit
    ? { executablePath: webkit.executablePath() }
    : { executablePath: process.env.SCENE_CHROMIUM, args: ["--no-sandbox", "--disable-gpu"] });
  try {
    const f = await fixture(browser, true), p = f.page, errors = [];
    f.document = applyOperations(emptyLibrary(), [
      { type: "onboard", value: true }, { type: "theme", value: "electric-yellow" },
      { type: "service", key: "netflix", value: true },
    ]);
    p.on("pageerror", error => errors.push(error.message));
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
    const btn = (scope, name) => scope.getByRole("button", { name, exact: true });
    const nav = name => btn(p.locator("nav:visible"), name).first().click();
    const search = p.locator("#search");
    const panel = kind => p.locator(`[data-state="${kind}"] .state-panel`);
    const capture = async name => {
      if (!process.env.SCENE_CAPTURES) return;
      await p.waitForTimeout(560);
      await p.screenshot({ path: path.join(process.env.SCENE_CAPTURES, engine.name() + "-state-" + name + ".png") });
    };
    let unblockLibrary, unblockSearch;
    const libraryGate = new Promise(resolve => { unblockLibrary = resolve; });
    const searchGate = new Promise(resolve => { unblockSearch = resolve; });
    await p.route("**/api/library", async route => {
      await libraryGate;
      return route.fulfill({ status: 503, json: { error: "Fixture unavailable" } });
    }, { times: 1 });
    await p.route("**/api/manga?*", r => r.fulfill({ json: { manga: [], hasMore: false } }));
    await p.route("**/api/search?*", async route => {
      const params = new URL(route.request().url()).searchParams;
      if (!params.has("stream")) return route.fallback();
      if (params.get("q") === "Failed request") return route.fulfill({ status: 503 });
      await searchGate;
      return route.fulfill({ contentType: "application/x-ndjson", body:
        JSON.stringify({ type: "complete", result: { titles: [], page: 1, hasMore: false } }) + "\n" });
    });
    await p.goto(origin);
    await p.locator(".scene-hub .state-loading").waitFor();
    assert.equal(await p.locator(".state-panel").count(), 0);
    unblockLibrary();
    await panel("offline").waitFor();
    await btn(panel("offline"), "Try again").click();
    await panel("play").waitFor();
    await capture("Home");
    await nav("Library");
    await p.locator(".library-panel .state-panel").waitFor();
    await capture("Library");
    for (const [name, kind] of [["In progress", "play"], ["Saved", "saved"], ["Finished", "finished"], ["Collections", "collections"]]) {
      await btn(p.locator('[aria-label="Library view"]'), name).click();
      const state = panel(kind);
      await state.waitFor();
      assert.equal(await state.locator("svg[aria-hidden=true]").count(), 1);
      for (const width of [320, 390, 768, 1440]) {
        await p.setViewportSize({ width, height: 844 });
        await noOverflow(p);
        assert(await state.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
        assert((await state.locator("button").boundingBox()).height >= 44);
      }
      if (kind === "saved") await capture("Wide");
      await p.setViewportSize({ width: 390, height: 844 });
    }
    await btn(panel("collections"), "New collection").click();
    await p.getByLabel("Collection name").waitFor();
    await nav("Calendar");
    await panel("calendar").waitFor();
    await capture("Calendar");
    await btn(panel("calendar"), "Find a title").click();
    await search.fill("Lost title");
    await search.press("Enter");
    const results = p.locator(".unified-search-results");
    await results.locator(".state-wordmark").waitFor();
    assert.equal(await results.locator(".skeleton-card").count(), 6);
    assert.equal(await results.locator(".state-panel").count(), 0);
    await capture("Loading");
    await p.emulateMedia({ reducedMotion: "reduce" });
    assert.equal(await results.locator(".state-wordmark").evaluate(el => el.getAnimations().length), 0);
    unblockSearch();
    await panel("search").waitFor();
    await capture("Search");
    assert.equal(await panel("search").evaluate(el => el.getAnimations({ subtree: true }).length), 0);
    await btn(panel("search"), "Edit search").click();
    assert(await search.evaluate(el => document.activeElement === el && el.value === "Lost title"));
    await search.fill("Failed request");
    await search.press("Enter");
    await p.locator(".error-notice").filter({ hasText: "Search could not connect" }).waitFor();
    assert.equal(await results.locator(".state-panel, .skeleton-card").count(), 0);
    f.document = applyOperations(f.document, [
      { type: "gaming", value: true }, { type: "game-status", id: "astro-bot", value: "later" },
    ]);
    await p.goto(origin);
    await nav("Library");
    await btn(panel("play"), "View saved titles").click();
    await p.locator(".cover-grid").getByText("ASTRO BOT", { exact: true }).first().waitFor();
    assert.equal(f.writes, 0);
    assert.deepEqual(errors, []);
    console.log("PASS", engine.name(), "loading, failed sync and retry, library tabs, calendar, search, reduced motion and zero writes");
  } finally { await browser.close(); }
}
(async () => {
  await run(chromium);
  if (process.env.SCENE_TEST_WEBKIT) await run(webkit);
})().catch(error => { console.error(error); process.exitCode = 1; });
