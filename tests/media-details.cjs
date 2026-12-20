// Run against a local Worker with the compiled fixture modules. All writes stay in memory.
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require(process.env.SCENE_PLAYWRIGHT_PATH || "playwright");
const { fixture, origin, noOverflow } = require("./mobile-flows.cjs");
const lib = name => require(path.resolve(process.argv[2], "lib", name + ".js"));
const { consentKey, policyVersion } = lib("privacy-consent");
const { titles } = lib("catalogue");
const { applyOperations, emptyLibrary } = lib("library-state");
const manga = {
  id: "kitsu-38", slug: "short-story", name: "Short story", poster: null,
  summary: "A short story.", chapters: 2, volumes: 1, publication: "Finished",
};
const watchlist = ["Dune", "Severance"].map((name, i) => ({
  ...titles.find(t => t.name === name),
  id: "tmdb-" + (i ? "tv-" : "movie-") + (420 + i), tmdbId: 420 + i, dataSource: "tmdb",
}));

async function check(browser, mobile) {
  const f = await fixture(browser, true), page = f.page, errors = [];
  if (!mobile) await page.setViewportSize({ width: 1280, height: 800 });
  page.on("pageerror", e => errors.push(e.message));
  f.document = applyOperations(emptyLibrary(), [
    { type: "onboard", value: true }, { type: "theme", value: "electric-yellow" },
    { type: "gaming", value: true }, { type: "game-platform", key: "ps5", value: true },
    { type: "service", key: "netflix", value: true },
    ...watchlist.map(title => ({ type: "title", title, fields: { saved: true } })),
  ]);
  await page.addInitScript(([key, version]) => localStorage.setItem(key,
    JSON.stringify({ version, savedAt: Date.now(), performance: false })), [consentKey, policyVersion]);
  await page.route("**/api/manga**", r => r.fulfill({ json: { manga: [manga], hasMore: false } }));
  await page.route("**/api/title/**", r => {
    const url = new URL(r.request().url()), title = watchlist.find(t => url.pathname.includes(t.id));
    if (!title || url.pathname.includes("/episodes")) return r.fallback();
    return r.fulfill({ json: url.pathname.includes("extras") ? { cast: [], directors: [], recommendations: [] } : { title } });
  });
  const dialog = page.locator(".title-modal[open]");
  const click = (scope, name) => scope.getByRole("button", { name, exact: true }).first().click();
  const navigate = name => click(page.locator("nav:visible"), name);
  async function browse(name) {
    if (mobile) await navigate("Search");
    await click(page.locator(".scene-browse:visible"), name);
  }
  async function checkDialog(name) {
    await dialog.getByRole("heading", { name, exact: true }).first().waitFor();
    await dialog.evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished.catch(() => {}))));
    assert(await dialog.evaluate(el => el.clientWidth === el.scrollWidth));
    assert((await dialog.locator(".close-dialog").boundingBox()).width >= 44);
  }
  async function save(action) {
    const written = page.waitForResponse(r => r.url() === origin + "/api/library" && r.request().method() === "POST");
    await action();
    assert((await written).ok());
  }

  await page.goto(origin);
  await page.locator(".daylight-header").waitFor();
  await navigate("Library");
  await click(page, "Film & TV watchlist");
  for (const title of watchlist) {
    await page.getByRole("button", { name: new RegExp("^View " + title.name + ",") }).first().click();
    await checkDialog(title.name);
    const series = title.kind === "series";
    await click(dialog, series ? "Track episodes" : "Where to watch");
    if (series) assert(await dialog.locator(".film-episodes").evaluate(el => el.open));
    else assert.equal(await page.evaluate(() => document.activeElement.id), "where-to-watch");
    await click(dialog, "Close dialog");
    await dialog.waitFor({ state: "hidden" });
  }

  await browse(mobile ? "Games" : "Gaming");
  await click(page.locator(".game-card"), "Game details for Split Fiction");
  await checkDialog("Split Fiction");
  await save(() => click(dialog, "Play later"));
  assert.equal(f.document.games["split-fiction"], "later");
  await save(() => dialog.getByRole("combobox").selectOption("playing"));
  assert.equal(f.document.games["split-fiction"], "playing");
  await click(dialog, "Close dialog");
  await dialog.waitFor({ state: "hidden" });

  await browse("Manga");
  await click(page.locator(".manga-card"), "Manga details for Short story");
  await checkDialog(manga.name);
  assert.equal(await dialog.locator(".hero-print").isVisible(), false);
  await save(() => click(dialog, "Want to read"));
  const advance = () => save(() => click(dialog, "Mark one more chapter read"));
  await advance();
  await dialog.getByText("1 chapter · 0 volumes read", { exact: true }).waitFor();
  assert.equal(f.document.manga[manga.id].progress.status, "reading");
  await advance();
  assert.deepEqual(f.document.manga[manga.id].progress, { status: "completed", chapters: 2, volumes: 0 });
  assert.equal(await dialog.getByRole("button", { name: "Mark one more chapter read" }).count(), 0);
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  await noOverflow(page);
  assert.deepEqual(errors, []);
  await f.context.close();
  console.log("PASS", mobile ? "mobile" : "desktop", "title actions and saved game and manga progress");
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.SCENE_CHROMIUM, args: ["--no-sandbox", "--disable-gpu", "--no-proxy-server"],
  });
  try {
    for (const mobile of [true, false]) await check(browser, mobile);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
