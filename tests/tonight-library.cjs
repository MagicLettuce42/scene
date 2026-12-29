// Isolated account and catalogue fixtures. Run with the same compiled modules as evening-plans.cjs.
/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium, webkit } = require(process.env.SCENE_PLAYWRIGHT_PATH || "playwright");
const { fixture, origin, noOverflow } = require("./mobile-flows.cjs");
const lib = name => require(path.resolve(process.argv[2], "lib", name + ".js"));
const { tonightOptions, libraryShortlist, tonightChange } = lib("tonight-library");
const { titles } = lib("catalogue");
const { applyOperations, projectLibrary, emptyLibrary, validateMutation } = lib("library-state");
const { libraryItems, localDay } = lib("scene-shelf");
const { calendarPlans, calendarFile } = lib("episode-plans");
const { watchMinutes } = lib("calendar-week");
const { canSchedule } = lib("evening-plans");
const { addDays } = lib("episode-calendar");
const { consentKey, policyVersion } = lib("privacy-consent");
/* eslint-enable @typescript-eslint/no-require-imports */

const now = new Date(), today = localDay(now);
function media(name, id) {
  const t = titles.find(t => t.name === name);
  return { ...t, poster: origin + t.poster, id: "tmdb-" + (t.kind === "movie" ? "movie" : "tv") + "-" + id,
    tmdbId: id, offers: [{ type: "sub", key: "netflix", name: "Netflix", url: "https://example.invalid" }],
    availabilityRegion: "GB", checked: now.toISOString(), live: true };
}
const movie = media("The Grand Budapest Hotel", 1);
const series = media("The Bear", 2);
const manga = { id: "kitsu-112", name: "Paper Skies", slug: "paper-skies", poster: null,
  summary: "", volumes: 7, chapters: 63, publication: "Finished" };
const initial = applyOperations(emptyLibrary(), [
  { type: "onboard", value: true }, { type: "auto-availability", value: false },
  { type: "theme", value: "electric-yellow" }, { type: "service", key: "netflix", value: true },
  { type: "film-place", title: movie, place: { minutes: 68, note: "Private fixture" } },
  { type: "tracking", title: series, value: true },
  { type: "gaming", value: true }, { type: "game-status", id: "astro-bot", value: "playing" },
  { type: "manga-progress", manga, fields: { status: "reading", chapters: 3, volumes: 0 } },
]);
const library = projectLibrary(initial), items = libraryItems(library);
const episode = (runtime, airDate = today) => new Map([["screen:tmdb-series-2",
  { episode: { season: 1, number: 1, runtime, airDate } }]]);
const options = (summaries = episode(24), l = library, shelf = items) => tonightOptions(shelf, l, summaries, now);
const fits = (pool = options(), n = 35, filter = "Watch") => libraryShortlist(pool, n, filter);
const keys = picks => picks.map(p => p.key);
assert.deepEqual(fits().map(p => p.minutes), [32, 24]);
assert.deepEqual(keys(fits()), ["screen:tmdb-movie-1", "screen:tmdb-series-2:s1:e1"]);
assert.equal(JSON.stringify(fits()).includes("Private fixture"), false);
assert.equal(fits(options(), 35, "All").length, 3);
assert.equal(fits(options(), 31).length, 1);
assert.equal(fits(options(), 32).length, 2);
for (const feed of [episode(40), episode(null), episode(24, addDays(today, 1)), episode(24, null)])
  assert.equal(fits(options(feed)).length, 1);
for (const runtime of [null, 68, 60])
  assert.equal(fits(options(undefined, library, items.map(i => i.format === "movie" ?
    { ...i, title: { ...i.title, runtime } } : i))).length, 1);
assert.equal(fits(options(undefined, { ...library, plans: { "screen:tmdb-series-2:s1:e1": today } })).length, 1);
assert.equal(fits(options(undefined, { ...library, home: { formats: ["movie"] } }), 35, "All").length, 1);
assert.equal(fits(options(undefined, { ...library, gamingEnabled: false }), 35, "Play").length, 0);
assert.equal(fits(tonightOptions(items, library, episode(24), new Date(+now + 86400001))).length, 0);
for (const filter of ["Play", "Read", "Watch"]) {
  const pick = fits(options(), 35, filter).at(-1);
  const n = filter === "Watch" ? 24 : 15;
  const change = tonightChange(pick, today, n, 35);
  assert.equal(tonightChange(pick, today, 36, 35), null);
  assert(!canSchedule({ existing: today }, [change]));
  const op = { type: "plan", ...change };
  const valid = minutes => validateMutation({ revision: 0, id: "tonight-fixture-001", operations: [{ ...op, minutes }] });
  assert(valid(n));
  for (const bad of [0, -1, 1.5, 361, "15"]) assert(!valid(bad));
  const saved = applyOperations(initial, valid(n).mutation.operations);
  const view = projectLibrary(saved);
  assert.deepEqual(view.games, library.games);
  assert.deepEqual(view.manga, library.manga);
  assert.deepEqual(view.history, library.history);
  const plan = calendarPlans(items, view.plans, view.planMinutes);
  assert.equal(plan[0].minutes, n);
  assert.equal(watchMinutes(plan[0]), filter === "Watch" ? 24 : 0);
  assert(calendarFile(plan).includes(n + " min"));
  const moved = applyOperations(saved, [{ type: "plan", key: op.key, date: addDays(today, 1) }]);
  assert.equal(projectLibrary(moved).planMinutes[op.key], n);
  const cleared = applyOperations(moved, [{ type: "plan", key: op.key, date: null }]);
  assert.deepEqual(projectLibrary(cleared).planMinutes, {});
}
console.log("PASS exact fits, exclusions, hidden formats, timed sessions, calendar durations and unchanged progress");

async function check(engine) {
  const browser = await engine.launch(engine === webkit ? { executablePath: webkit.executablePath() }
    : { executablePath: process.env.SCENE_CHROMIUM, args: ["--no-sandbox", "--disable-gpu"] });
  try {
    const f = await fixture(browser, true), p = f.page;
    f.document = initial;
    const errors = [];
    p.on("pageerror", e => errors.push(e.message));
    p.setDefaultTimeout(15000);
    await p.setViewportSize({ width: engine === webkit ? 390 : 1280, height: 900 });
    await p.addInitScript(([key, version]) => localStorage.setItem(key,
      JSON.stringify({ version, savedAt: Date.now(), performance: false })), [consentKey, policyVersion]);
    if (engine === webkit && origin.startsWith("http:")) await p.route(origin + "/", async r => {
      const response = await r.fetch(), headers = response.headers();
      headers["content-security-policy"] = headers["content-security-policy"]?.replace(/upgrade-insecure-requests/g, "");
      await r.fulfill({ response, headers });
    });
    await p.route("**/api/title/*/episodes**", r => r.fulfill({ json: {
      seasons: [{ number: 1, episodeCount: 1 }], season: 1,
      episodes: [{ number: 1, airDate: today, runtime: 24 }],
    }}));
    const button = (name, root = p) => root.getByRole("button", { name, exact: true }).first();
    const board = p.locator(".tn-board:visible");
    await p.goto(origin);
    await button("What fits tonight?").click();
    await board.getByText("32 min left").waitFor();
    await board.getByText("24 min").waitFor();
    assert.equal(await board.locator(".tn-card").count(), 3);
    for (const width of [320, 390, 768, 1280, 390]) {
      await p.setViewportSize({ width, height: 900 });
      await noOverflow(p);
    }
    await board.getByText(movie.name).click();
    await board.getByText(/3 min spare/).waitFor();
    await button("Cancel", board).click();
    await button("Read", board).click();
    await board.locator(".tn-card").filter({ hasText: manga.name }).click();
    await board.getByLabel("Session minutes").fill("36");
    assert(await button("Confirm plan", board).isDisabled());
    await board.getByLabel("Session minutes").fill("15");
    assert.deepEqual(projectLibrary(f.document).plans, {});
    await button("Confirm plan", board).click();
    await board.getByText(/Tonight is booked/).waitFor();
    for (let i = 0; i < 80 && !f.document.preferences?.planMinutes; i++) await p.waitForTimeout(80);
    assert.equal(f.document.preferences.planMinutes["manga:" + manga.id], 15);
    await p.reload();
    await button("Calendar", p.locator("nav:visible")).click();
    await p.locator(".scene-row").filter({ hasText: manga.name }).filter({ hasText: "15 min" }).first().waitFor();
    await button("What fits tonight?").click();
    await board.getByText(/Tonight is booked/).waitFor();
    assert.deepEqual(projectLibrary(f.document).manga, library.manga);
    assert.deepEqual(errors, []);
    console.log(engine.name(), "PASS Home and Calendar, widths, confirm, persistence and collision handling");
  } finally { await browser.close(); }
}
(async () => { await check(chromium); if (process.env.SCENE_TEST_WEBKIT) await check(webkit); })()
  .catch(e => { console.error(e.message.slice(0, 400), e.stack?.split("\n").slice(-4)); process.exitCode = 1; });
