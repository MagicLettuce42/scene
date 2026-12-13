// Run against compiled CommonJS fixtures, as in discovery-library.cjs. No live account is used.
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require(process.env.SCENE_PLAYWRIGHT_PATH || "playwright");
const { fixture, origin, noOverflow } = require("./mobile-flows.cjs");
const lib = (name) => require(path.resolve(process.argv[2], "lib", name + ".js"));
const { applyOperations, emptyLibrary, projectLibrary, validateMutation } = lib("library-state");
const { addDays } = lib("episode-calendar");
const { localDay, libraryItems } = lib("scene-shelf");
const { calendarFile, calendarPlans, episodeSchedule, episodeKey } = lib("episode-plans");
const { searchGames } = lib("gaming");
const { franchises, franchiseFor, matchesFranchise } = lib("franchises");
const today = localDay(new Date()),
  tomorrow = addDays(today, 1);
const seriesKey = "screen:tmdb-series-1";
const offer = { key: "netflix", name: "Netflix", type: "sub", url: "https://example.invalid" };
const series = {
  id: "tmdb-tv-1",
  tmdbId: 1,
  kind: "series",
  name: "Severance",
  year: 2022,
  offers: [offer],
  genres: ["Drama"],
  poster: origin + "/posters/tv-44933.jpg",
  summary: "",
  availabilityRegion: "GB",
  checked: new Date().toISOString(),
};
const film = {
  ...series,
  kind: "movie",
  name: "Resident Evil",
  year: 2002,
  tmdbId: 2,
  id: "tmdb-movie-2",
  poster: null,
};
const manga = {
  id: "kitsu-38",
  slug: "resident-evil",
  name: "Resident Evil Manga",
  poster: null,
  summary: "",
  chapters: 25,
  volumes: 3,
  publication: "finished",
  startDate: "2012-01-01",
};
const ops = [
  { type: "onboard", value: true },
  { type: "theme", value: "daylight" },
  { type: "gaming", value: true },
  { type: "service", key: "netflix", value: true },
  { type: "episode", title: series, season: 1, episodes: [1, 2], value: true },
  { type: "title", title: film, fields: { saved: true, watched: true } },
  { type: "plan", key: episodeKey(seriesKey, 1, 3), date: addDays(today, -1) },
  { type: "game-status", id: "resident-evil-0", value: "finished" },
  { type: "game-status", id: "resident-evil-2", value: "playing" },
  { type: "game-status", id: "resident-evil-4", value: "finished" },
  { type: "manga-progress", manga, fields: { status: "reading" } },
];
const valid = (operations) => validateMutation({ revision: 0, id: "example-1234-mutation", operations });
assert.equal(franchiseFor("  RESIDENT  evil "), franchises[0]);
assert.equal(franchiseFor("resident evil 3"), undefined);
assert.ok(!matchesFranchise(franchises[1], "Star Warships"));
const dates = episodeSchedule(seriesKey, 1, [3, 4, 5, 6, 7], "2028-02-28", 2);
assert.deepEqual(
  dates.map((d) => d.date),
  ["2028-02-28", "2028-02-28", "2028-02-29", "2028-02-29", "2028-03-01"],
);
assert.ok(valid(dates.map((d) => ({ type: "plan", ...d }))));
assert.equal(episodeSchedule(seriesKey, 1, [2], today, 2, addDays(today, -1)).length, 0);
assert.equal(episodeSchedule(seriesKey, 1, Array(101).fill(1), today, 2).length, 0);
assert.deepEqual(
  episodeSchedule(seriesKey, 1, [5, 4, 3], today, 1, tomorrow).map((d) => d.date),
  [today, today, tomorrow],
);
const doc = applyOperations(emptyLibrary(), ops);
const items = libraryItems(projectLibrary(doc));
const planList = calendarPlans(items, {
  [seriesKey]: today,
  [seriesKey + ":s1:e2"]: today,
  [seriesKey + ":s1:e4"]: tomorrow,
});
assert.equal(planList.length, 2);
const value = calendarFile([
  { ...planList[1], item: { ...planList[1].item, name: "🎬".repeat(80) + ", a;\nEND:VEVENT" } },
]);
assert.ok(value.split("\r\n").every((line) => Buffer.byteLength(line) <= 75));
assert.equal(value.split("\r\nEND:VEVENT").length, 2);
assert.ok(value.startsWith("BEGIN:VCALENDAR\r\n") && value.endsWith("END:VCALENDAR\r\n"));
const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const members = [
  "tmdb-movie-2",
  "tmdb-series-1",
  "game:resident-evil-2",
  "manga:kitsu-38",
  "game:invalid",
  "manga:kitsu-999",
];
const changes = [
  { type: "collection", id, name: "New", action: "create" },
  ...members.map((key) => ({ type: "collection-member", key, id, value: true })),
];
assert.ok(valid(changes));
assert.deepEqual(
  Object.keys(projectLibrary(applyOperations(doc, changes)).collections[0].members),
  members.slice(0, 4),
);
console.log("PASS Calendar arithmetic, export escaping, mixed membership validation and franchise matching.");
const synced = async (fn) => {
  for (let i = 0; i < 60; i++) {
    if (fn()) return;
    await new Promise((r) => setTimeout(r, 80));
  }
  assert.ok(fn(), "Fixture failed to sync");
};
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.SCENE_CHROMIUM || "/usr/bin/chromium",
    args: ["--no-sandbox", "--disable-gpu", "--no-proxy-server"],
  });
  const f = await fixture(browser, true);
  const p = f.page,
    errors = [];
  const b = (name) => p.getByRole("button", { name, exact: true });
  const nav = (name) => p.locator("nav:visible").getByRole("button", { name, exact: true }).first().click();
  const state = () => projectLibrary(f.document);
  const screenshot = async (name) => {
    if (process.env.SCENE_CAPTURES)
      await p.screenshot({ path: path.join(process.env.SCENE_CAPTURES, name + ".png") });
  };
  const widths = async (name) => {
    for (const width of [320, 390, 768, 1280, 390]) {
      await p.setViewportSize({ width, height: 844 });
      await noOverflow(p);
      if (width === 1280 || width === 390) await screenshot(name + width);
      assert.equal(
        await p.locator("dialog[open]").evaluateAll((ds) => ds.some((d) => d.scrollWidth > d.clientWidth + 1)),
        false,
      );
    }
  };
  try {
    f.document = doc;
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (msg) => {
      if (msg.type() === "error") console.error(msg.text().slice(0, 750));
    });
    await p.emulateMedia({ reducedMotion: "reduce" });
    await p.route("**/api/**", (route) => {
      const url = new URL(route.request().url());
      const send = (json) => route.fulfill({ json });
      if (url.pathname === "/api/manga") return send({ manga: [manga], hasMore: false, chapters: [] });
      if (url.pathname === "/api/for-you") return send({ picks: [] });
      if (url.pathname === "/api/reminders") return send({ reminders: [], endpoints: [], publicKey: null });
      if (url.pathname === "/api/availability-alerts")
        return send({ enabled: false, automatic: false, events: [] });
      if (url.pathname === "/api/discover") return send({ titles: [series], genres: ["Drama"] });
      if (url.pathname === "/api/games")
        return send({
          games: searchGames(url.searchParams.get("q"), true),
          page: 1,
          hasMore: false,
          mode: "igdb",
        });
      if (url.pathname.endsWith("/calendar")) return send({ partial: false, episodes: [] });
      if (url.pathname.endsWith("/episodes"))
        return send({
          seasons: [
            { number: 1, episodeCount: 10, name: "Season 1", airDate: "2020-01-01" },
            { number: 2, episodeCount: 6, name: "Season 2", airDate: addDays(today, 3) },
          ],
          season: 1,
          episodes: Array.from({ length: 10 }, (_, i) => ({
            number: i + 1,
            airDate: i === 9 ? null : i === 8 ? tomorrow : "2020-01-02",
            name: "Spoiler",
            runtime: 40,
          })),
        });
      if (url.pathname === "/api/search" && url.searchParams.has("stream")) {
        const result = {
          titles: [
            film,
            ...[
              { offers: [] },
              { availabilityRegion: "US" },
              { offers: [{ ...offer, type: "rent" }] },
              { offers: [{ ...offer, key: "prime" }] },
            ].map((fields, i) => ({
              ...film,
              id: "tmdb-movie-" + (10 + i),
              tmdbId: 10 + i,
              name: "Resident Evil Unavailable " + i,
              ...fields,
            })),
          ],
          page: 1,
          hasMore: false,
        };
        return route.fulfill({
          contentType: "application/x-ndjson",
          body: JSON.stringify({ type: "complete", result }) + "\n",
        });
      }
      return route.fallback();
    });
    await p.goto(origin);
    await p.locator(".mobile-nav button").first().waitFor();
    if (await b("Essential only").isVisible()) await b("Essential only").click();
    await nav("Search");
    await p.locator(".world-links button").first().click();
    await p.locator(".guide-row").first().waitFor();
    await p.getByLabel("Timeline order").selectOption("story");
    await p.locator(".guide-list").getByText("Resident Evil 0", { exact: true }).waitFor();
    assert.equal(await p.locator(".guide-row").count(), 13);
    assert.equal(await p.locator(".guide-row strong").first().innerText(), "Resident Evil 0");
    await widths("guide");
    await p.locator(".guide-next").click();
    await p.locator(".guide-actions").getByText("Finished", { exact: true }).click();
    await synced(() => state().games["resident-evil-2"] === "finished");
    await p.getByLabel("Timeline order").selectOption("release");
    await p.getByRole("group", { name: "Franchise format" }).getByText("Films").click();
    assert.equal(await p.locator(".guide-row").count(), 1);
    assert.doesNotMatch(await p.locator(".guide-list").innerText(), /Unavailable/);
    await p.getByRole("group", { name: "Franchise format" }).getByText("Manga").click();
    await p.locator(".guide-row").click();
    await b("Completed").click();
    await synced(() => state().manga[manga.id].progress.status === "completed");
    await b("Search results").click();
    await p.locator(".world-links button").first().waitFor();
    console.log(
      "PASS Franchise guides, platform status, available services, manga progress and return to standard search.",
    );
    await nav("Library");
    await b("Collections").click();
    await b("New collection").click();
    await p.getByLabel("Collection name").fill("Sunday nights");
    await b("Create collection").click();
    for (const name of ["Resident Evil 2", "Severance", "Resident Evil", "Resident Evil Manga"]) {
      await p
        .locator(".my-collections .scene-row strong")
        .filter({ hasText: new RegExp("^" + name + "$") })
        .click();
    }
    await b("Done").click();
    await synced(() => Object.keys(state().collections[0]?.members || {}).length === 4);
    await widths("collection");
    await p.locator(".my-collections .scene-row").getByText("Severance", { exact: true }).click();
    await b("Plan episodes").click();
    await b("Episode 4").waitFor();
    assert.equal(await p.locator(".episode-choices button").count(), 5);
    await p.getByText("Catch up before", { exact: false }).click();
    await b("Episode 6").click();
    assert.equal(await p.locator(".plan-preview div").count(), 3);
    await widths("planner");
    await b("Add to calendar").click();
    await synced(() => Object.keys(state().plans).length === 5);
    await p.locator(".toast.visible button").click();
    await synced(() => Object.keys(state().plans).length === 1);
    console.log("PASS Mixed collections, episode exclusions, catch-up before the next season and batch Undo.");
    await nav("Calendar");
    await p.getByText("Missed plans", { exact: false }).click();
    await p.locator(".missed-plans .scene-row").first().click();
    await b("Update calendar").click();
    await synced(() => state().plans[episodeKey(seriesKey, 1, 3)] === today);
    const download = p.waitForEvent("download");
    await b("Export plans (.ics)").click();
    assert.equal((await download).suggestedFilename(), "Scene-calendar.ics");
    await b("Add title").click();
    await b("Plan episodes of Severance").click();
    await p.getByLabel("Viewing pace").selectOption("2");
    await b("Add to calendar").click();
    await synced(() => state().plans[episodeKey(seriesKey, 1, 6)] === tomorrow);
    await p.evaluate(() => window.scrollTo(0, 0));
    await widths("calendar");
    await b("Severance · S1 E3").click();
    await b("Mark watched").click();
    await synced(
      () => state().tracking[0].progress.episodes[1][3] && !state().plans[episodeKey(seriesKey, 1, 3)],
    );
    assert.equal(await p.getByText("S1 E3", { exact: true }).count(), 0);
    await p.locator(".toast.visible button").click();
    await synced(
      () =>
        !state().tracking[0].progress.episodes[1][3] && state().plans[episodeKey(seriesKey, 1, 3)] === today,
    );
    assert.deepEqual(errors, []);
    console.log(
      "PASS Reschedule, calendar download, multi-evening pace, watched progress, phone and desktop layouts.",
    );
  } catch (e) {
    console.error(errors, (await p.locator("body").innerText()).slice(0, 1150));
    await screenshot("failed");
    throw e;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
