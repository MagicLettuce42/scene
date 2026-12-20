// Run against the local Worker with compiled fixtures. No live identities or account writes.
/* eslint-disable @typescript-eslint/no-require-imports -- Load the compiled CommonJS fixtures from the supplied directory. */
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium, webkit } = require(process.env.SCENE_PLAYWRIGHT_PATH || "playwright");
const { fixture, origin, noOverflow } = require("./mobile-flows.cjs");
const lib = name => require(path.resolve(process.argv[2], "lib", name + ".js"));
const { consentKey, policyVersion } = lib("privacy-consent");
/* eslint-enable @typescript-eslint/no-require-imports */
const { applyOperations, applyMutation, projectLibrary, emptyLibrary, validateMutation } = lib("library-state");
const { goalCounts, activeGoals, readGoals } = lib("entertainment-goals");
const { wrapped } = lib("activity-history");
const { localDay } = lib("scene-shelf");
const year = Number(localDay(new Date()).slice(0, 4));
const goals = (fields, y = year) => ({ type: "goals", year: y, fields });
const valid = op => validateMutation({ id: "annual-goals-test", revision: 0, operations: [op] });
const targets = { films: 5, series: 1, games: 4, chapters: 20 };
for (const data of [targets, { films: null }, { games: 99999 }]) assert(valid(goals(data)));
for (const data of [[], null, {}, { films: 0 }, { series: 2.5 }, { chapters: -1 }, { films: 100000 },
  { games: true }, { films: "5" }, { episodes: 4 }, { films: 1, progress: 7 }, JSON.parse('{"__proto__":2}')])
  assert.equal(valid(goals(data)), null);
for (const y of [2010.5, 1999, 2101, "2026", null]) assert.equal(valid(goals(targets, y)), null);
assert.deepEqual(readGoals({ bad: targets, 2026: { games: null }, 2025: { chapters: -3 } }), {});
const film = { id: "tmdb-movie-8", name: "Feature", kind: "movie", tmdbId: 8, poster: null, year: 2025, genres: [], offers: [] };
const series = { ...film, id: "tmdb-tv-22", name: "Series", kind: "series", tmdbId: 22 };
const watched = (title, value) => ({ type: "title", title, fields: { watched: value } });
const chapters = n => ({ type: "manga-progress", fields: { chapters: n, status: "reading" }, manga: {
  id: "kitsu-38", slug: "short-story", name: "Short story", poster: null, summary: "", chapters: 30, publication: "Finished" } });
const game = value => ({ type: "game-status", id: "split-fiction", value });
const history = action => ({ type: "history", action });
const batch = (id, day, ...operations) => ({ id, day, at: Date.parse(day + "T12:00Z"), operations });
const today = localDay(new Date());
const base = applyOperations(emptyLibrary(), [
  { type: "onboard", value: true }, { type: "theme", value: "electric-yellow" },
  { type: "auto-availability", value: false }, { type: "gaming", value: true }, chapters(4),
]);
const initial = applyMutation(base, batch("starting", today, {
  type: "episode", title: series, season: 1, episodes: [1, 2, 3], value: true
}));
const counts = (doc, y = year) => goalCounts(projectLibrary(doc).history, y);
const zero = { films: 0, series: 0, games: 0, chapters: 0 };
assert.deepEqual(counts(initial), zero);
const finish = batch("finished", today, watched(series, true), watched(film, true), game("finished"), chapters(9.5));
const completed = applyMutation(initial, finish);
assert.deepEqual(counts(completed), { films: 1, series: 1, games: 1, chapters: 5.5 });
assert.equal(applyMutation(completed, finish), completed);
assert.deepEqual(counts(applyMutation(completed, { ...finish, id: "repeat" })), counts(completed));
assert.equal(wrapped(completed.history, String(year)).counts.episodes, 3);
assert.deepEqual(activeGoals(completed.history, year, targets).map(g => g.remaining), [4, 0, 3, 14.5]);
const undo = applyMutation(completed, { ...batch("undo", today, watched(series, false), watched(film, false),
  game("playing"), chapters(4)), undoOf: finish.id, undoBase: "starting" });
assert.deepEqual(counts(undo), zero);
const correct = applyMutation(completed, batch("correct", (year + 1) + "-01-01",
  watched(film, false), watched(series, false), game("playing"), chapters(7)));
assert.deepEqual(counts(correct), { ...zero, chapters: 3 });
assert.deepEqual(counts(correct, year + 1), zero);
const imported = applyMutation(base, batch("legacy", today, { ...watched(series, true), import: true }));
assert.deepEqual(counts(imported), zero);
const paused = applyMutation(initial, batch("paused", today, history("pause")));
assert.deepEqual(counts(applyMutation(paused, finish)), zero);
const planned = applyOperations(completed, [goals(targets), goals({ series: 12 }, year + 1), goals({ films: 8, games: null })]);
assert.deepEqual(projectLibrary(planned).goals, {
  [year]: { films: 8, series: 1, chapters: 20 }, [year+1]: { series: 12 }
});
assert.equal(completed.preferences.goals, undefined);
const cleared = applyMutation(planned, batch("clear", today, history("clear")));
assert.deepEqual(counts(cleared), zero);
assert.deepEqual(projectLibrary(cleared).goals, planned.preferences.goals);
assert.deepEqual(cleared.games, completed.games);
console.log("PASS yearly targets, series vs episodes, retries, undo, corrections across years, imports, pause and clear");
async function run(engine) {
  const browser = await engine.launch(engine === webkit
    ? { executablePath: webkit.executablePath() }
    : { executablePath: process.env.SCENE_CHROMIUM, args: ["--no-sandbox", "--disable-gpu"] });
  try {
    const f = await fixture(browser, true), p = f.page, errors = [];
    f.document = completed;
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
    await p.route("**/api/library", r => {
      if (r.request().method() === "POST") {
        const payload = r.request().postDataJSON();
        if (!validateMutation(payload)) errors.push("Invalid library mutation");
        for (const op of payload.operations) if (!["refresh","goals","history"].includes(op.type)) errors.push(op.type);
      }
      return r.fallback();
    });
    const press = (scope, name) => scope.getByRole("button", { name, exact: true }).first().click();
    const dialog = p.locator("dialog[open]").last();
    const panel = dialog.locator(".entertainment-goals");
    const fit = async () => {
      for (const width of [320, 390, 768, 1440]) {
        await p.setViewportSize({width, height: 844});
        await noOverflow(p);
        assert(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
        assert(await panel.locator("button:visible").evaluateAll(nodes => nodes.every(n => n.offsetHeight >= 44)));
      }
      await p.setViewportSize({width: 390, height: 844});
    };
    async function visit() {
      await p.goto(origin);
      await press(p.locator("nav:visible"), "Library");
      await p.locator(".goals-shortcut").click();
      await panel.waitFor();
    }
    async function send(scope, name, type = "goals") {
      const sent = p.waitForResponse(r => r.url() === origin + "/api/library" && r.request().method() === "POST" &&
        r.request().postDataJSON().operations.some(op => op.type === type));
      await press(scope, name);
      assert((await sent).ok());
    }
    const field = name => panel.getByLabel(name, {exact:true});
    const choose = y => panel.getByRole("combobox",{name:"Goal year"}).selectOption(String(y));
    const summary = text => panel.getByText(text, {exact:true}).waitFor();
    await visit();
    await press(panel, "Set goals"); await fit();
    await field("Films watched").fill("0");
    await press(panel, "Save goals");
    await panel.getByRole("alert").waitFor();
    await field("Films watched").fill("5");
    await field("Series finished").fill("1");
    await field("Games finished").fill("4");
    await field("Manga chapters").fill("20");
    await send(panel, "Save goals");
    await summary("1 of 4 reached");
    await fit();
    assert.deepEqual(projectLibrary(f.document).goals[year], targets);
    await visit();
    await summary("1 of 4 reached");
    assert.equal(await panel.getByRole("progressbar",{name:"Manga chapters"}).getAttribute("aria-valuenow"), "5.5");
    await press(panel, "Edit goals");
    await field("Series finished").fill("");
    await send(panel, "Save goals"); await summary("0 of 3 reached");
    await choose(year + 1);
    await press(panel, "Set goals");
    await field("Films watched").fill("30");
    await send(panel, "Save goals");
    await summary("0 of 1 reached");
    await press(panel, "Edit goals");
    await press(panel, "Remove goals"); await press(panel, "Keep goals");
    await press(panel, "Remove goals"); await send(panel, "Confirm removal");
    assert.equal(projectLibrary(f.document).goals[year+1], undefined);
    await choose(year); await summary("0 of 3 reached");
    await press(dialog, "Close");
    await press(p, "Wrapped");
    await dialog.getByText("Private activity history", {exact:true}).click();
    await send(dialog, "Pause activity history", "history");
    await press(dialog,"Close"); await p.locator(".goals-shortcut").click();
    await panel.getByText(/Activity history is paused/).waitFor();
    await press(dialog, "Close"); await press(p, "Wrapped");
    await dialog.getByText("Private activity history", {exact:true}).click();
    await press(dialog,"Clear activity history"); await send(dialog, "Yes, clear history", "history");
    await press(dialog, "Close"); await p.locator(".goals-shortcut").click();
    await summary("0 of 3 reached");
    assert.equal(await panel.getByRole("progressbar",{name:"Manga chapters"}).getAttribute("aria-valuenow"), "0");
    assert.equal(f.document.preferences.goals[year].films, 5);
    assert.deepEqual(f.document.games, completed.games);
    assert.deepEqual(errors, []);
    console.log("PASS",engine.name(),"four widths, goal validation, save, reload, next year, removal, pause and clear");
  } finally { await browser.close(); }
}
(async () => {
  await run(chromium);
  if (process.env.SCENE_TEST_WEBKIT) await run(webkit);
})().catch(e => { console.error(e); process.exitCode = 1; });
