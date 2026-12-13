// Run against the local Worker using the mobile-flows account fixture.
const assert = require("node:assert/strict"),
  path = require("node:path"),
  fs = require("node:fs");
const { chromium } = require(process.env.SCENE_PLAYWRIGHT_PATH || "playwright");
const { fixture, origin, noOverflow } = require("./mobile-flows.cjs");
const lib = (name) => require(path.resolve(process.argv[2], "lib", name + ".js"));
const { calendarWeek, durationLabel } = lib("calendar-week");
const { calendarPlans, episodeKey } = lib("episode-plans");
const { localDay, libraryItems } = lib("scene-shelf");
const { applyOperations, emptyLibrary, projectLibrary } = lib("library-state");
const { titles } = lib("catalogue"),
  { addDays } = lib("episode-calendar");
const today = localDay(new Date()),
  at = (n) => addDays(today, n);
const media = (id, name) => {
  const t = titles.find((t) => t.name === name);
  return {
    ...t,
    poster: origin + t.poster,
    id: "tmdb-" + (t.kind === "movie" ? "movie" : "tv") + "-" + id,
    tmdbId: id,
    offers: [],
    availabilityRegion: "GB",
  };
};
const bear = media(1, "The Bear"),
  dune = media(2, "Dune"),
  other = media(3, "Knives Out");
const document = applyOperations(emptyLibrary(), [
  { type: "onboard", value: true },
  { type: "theme", value: "daylight" },
  { type: "gaming", value: true },
  { type: "episode", title: bear, season: 1, episodes: [1], value: true },
  { type: "title", title: dune, fields: { saved: true } },
  { type: "title", title: other, fields: { saved: true } },
  { type: "service", key: "netflix", value: true },
  {
    type: "service-cost",
    key: "netflix",
    region: "GB",
    value: { cycle: "month", amount: 1001, renewal: at(2) },
  },
  { type: "game-status", id: "astro-bot", value: "playing" },
  { type: "plan", key: "game:astro-bot", date: at(4) },
  { type: "plan", key: "screen:tmdb-movie-2", date: at(1) },
  { type: "plan", key: "screen:tmdb-movie-3", date: at(7) },
  ...[1, 2, 3].map((n) => ({ type: "plan", key: episodeKey("screen:tmdb-series-1", 1, n), date: today })),
]);
const library = projectLibrary(document);
const items = libraryItems(library),
  plans = calendarPlans(items, library.plans);
const premiere = { date: at(6), key: "screen:tmdb-series-1", label: "Season 2" };
const input = {
  start: today,
  today,
  items,
  plans,
  region: "GB",
  selected: ["netflix"],
  costs: library.serviceCosts,
  releases: [premiere, premiere, { ...premiere, date: at(7) }],
};
const result = calendarWeek(input);
assert.equal(result.planCount, 4);
assert.equal(result.releaseCount, 1);
assert.equal(result.minutes, 2 * bear.runtime + dune.runtime);
assert.equal(durationLabel(result.minutes), "3h 45m");
assert.equal(result.renewalTotal, 1001);
assert.equal(calendarWeek({ ...input, selected: [] }).renewalCount, 0);
assert.equal(calendarWeek({ ...input, start: at(7) }).planCount, 1);
const rollover = {
  ...input,
  start: "2028-02-25",
  today: "2028-01-01",
  costs: { netflix: { amount: 1111, cycle: "month", renewal: "2027-12-31" } },
};
assert.equal(calendarWeek(rollover).days[4].renewals[0].date, "2028-02-29");
assert.equal(calendarWeek({ ...rollover, today: "2028-03-01" }).renewalCount, 0);
assert.equal(calendarWeek({ ...rollover, start: "2028-03-31" }).days[0].renewals[0].date, "2028-03-31");
assert.equal(
  calendarWeek({ ...rollover, region: "GB", selected: ["hulu"], costs: { hulu: rollover.costs.netflix } })
    .renewalCount,
  0,
);
assert.equal(
  calendarWeek({ ...rollover, region: "US", selected: ["hulu"], costs: { hulu: rollover.costs.netflix } })
    .renewalCount,
  1,
);
console.log(
  "PASS Week boundaries, episode runtime, duplicate releases, regional renewals, leap day and month-end estimates.",
);
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.SCENE_CHROMIUM,
    env: { ...process.env, TMPDIR: path.resolve(require("node:os").tmpdir()) },
    args: ["--no-sandbox", "--disable-gpu", "--no-proxy-server"],
  });
  const f = await fixture(browser, true),
    p = f.page,
    b = (name) => p.getByRole("button", { name, exact: true });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  f.document = document;
  p.setDefaultTimeout(5000);
  await p.route("**/api/title/**/calendar?*", (r) =>
    r.fulfill({ json: { partial: false, episodes: [{ season: 2, number: 2, airDate: at(3) }] } }),
  );
  try {
    await p.goto(origin);
    await p.locator(".mobile-nav button").first().waitFor();
    if (await b("Essential only").isVisible()) await b("Essential only").click();
    await p.locator("nav:visible").getByRole("button", { name: "Calendar", exact: true }).first().click();
    await b("Week").click();
    await p.getByText("New release", { exact: true }).waitFor();
    assert.equal(await p.locator(".agenda-day").count(), 7);
    assert.equal(await p.locator(".agenda-charge").count(), 0);
    assert.match(await p.locator(".agenda-summary").innerText(), /3h 45m/);
    await b("Show renewals").click();
    await p.locator(".agenda-charge").getByText("£10.01").waitFor();
    for (const width of [320, 390, 1280, 390]) {
      await p.setViewportSize({ width, height: 844 });
      await noOverflow(p);
      if (process.env.SCENE_CAPTURES)
        await p.screenshot({ path: path.join(process.env.SCENE_CAPTURES, "week" + width + ".png") });
    }
    const download = p.waitForEvent("download");
    await b("Export week (.ics)").click();
    const file = await download;
    assert.equal(file.suggestedFilename(), "Scene-calendar.ics");
    const calendar = fs.readFileSync(await file.path(), "utf8");
    assert.equal(calendar.match(/BEGIN:VEVENT/g).length, 4);
    assert.doesNotMatch(calendar, /Netflix|10\.01|Knives Out|S2 E2/);
    await b("Next week").click();
    await p.locator(".agenda-day").getByText("Knives Out").waitFor();
    await b("Previous week").click();
    await p.locator(".agenda-add").nth(5).click();
    await p.getByLabel("Search your library").waitFor();
    await p.locator("dialog[open]").getByRole("button", { name: "Close" }).click();
    await p.locator(".agenda-entry").first().click();
    await b("Mark watched").waitFor();
    await p.locator("dialog[open]").getByRole("button", { name: "Close" }).click();
    await b("Day").click();
    await p.locator(".scene-week").waitFor();
    await b("Week").click();
    assert.equal(await p.locator(".agenda-charge").count(), 0);
    assert.deepEqual(errors, []);
    console.log(
      "PASS Live component on fixture account, renewals opt-in, date navigation, export isolation, add/edit and responsive layouts.",
    );
  } catch (e) {
    console.error((await p.locator("body").innerText()).slice(-560));
    throw e;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
