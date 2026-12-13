const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require(process.env.SCENE_PLAYWRIGHT_PATH || "playwright");
const { fixture, origin, noOverflow } = require("./mobile-flows.cjs");
const lib = (name) => require(path.resolve(process.argv[2], "lib", name + ".js"));
const { calendarPlans, episodeKey } = lib("episode-plans");
const { localDay, libraryItems } = lib("scene-shelf");
const { applyOperations, emptyLibrary, projectLibrary } = lib("library-state");
const { titles } = lib("catalogue");
const { addDays } = lib("episode-calendar");
const {
  clockLabel,
  eveningWindow,
  eveningDays,
  screenCandidates,
  eveningPicks,
  tonightPicks,
  suggestWeek,
  moveMissed,
  canSchedule,
} = lib("evening-plans");
const today = localDay(new Date()),
  at = (n) => addDays(today, n);
function media(id, name, minutes) {
  const t = titles.find((t) => t.name === name);
  return {
    ...t,
    poster: origin + t.poster,
    id: "tmdb-" + (t.kind === "movie" ? "movie" : "tv") + "-" + id,
    tmdbId: id,
    runtime: minutes,
    offers: [{ type: "sub", key: "netflix", name: "Netflix", url: "https://example.invalid" }],
    availabilityRegion: "GB",
    checked: new Date().toISOString(),
    live: true,
  };
}
const libraryTitles = [
  media(1, "The Bear", 35),
  media(2, "Dune", 120),
  media(3, "Knives Out", 111),
  media(4, "Paddington 2", 100),
  media(5, "Severance", 50),
];
const screen = "screen:tmdb-series-5",
  ep = (n) => episodeKey(screen, 1, n);
const plans = { [ep(2)]: at(-2), [ep(1)]: at(-1), [ep(3)]: at(5), "screen:tmdb-movie-4": today };
const initial = applyOperations(emptyLibrary(), [
  { type: "onboard", value: true },
  { type: "theme", value: "daylight" },
  { type: "service", key: "netflix", value: true },
  ...libraryTitles.map((title) => ({ type: "title", title, fields: { saved: true } })),
  ...Object.entries(plans).map(([key, date]) => ({ type: "plan", key, date })),
]);
const library = projectLibrary(initial),
  items = libraryItems(library),
  scheduled = calendarPlans(items, plans);
const now = new Date(),
  clock = new Date(today + "T19:30:01");
const slot = eveningWindow(today, "18:00", "21:31", clock);
assert.equal(clockLabel(slot.start), "19:31");
assert.equal((slot.end - slot.start) / 60000, 120);
assert.equal(eveningWindow(today, "18:00", "19:30", clock), null);
assert.equal(eveningWindow(today, "18:00", "", clock), null);
assert.equal(eveningWindow(today, "23:45", "01:15", clock).end, new Date(at(1) + "T01:15:00").getTime());
assert.equal(eveningDays(today, today, plans).filter((d) => !d.busy).length, 5);
const candidates = screenCandidates(items, library, now);
assert.equal(candidates.length, 3);
assert.equal(screenCandidates(items, { ...library, region: "US" }, now).length, 0);
assert.equal(screenCandidates(items, { ...library, selected: ["prime"] }, now).length, 0);
assert.equal(screenCandidates(items, library, new Date(now.getTime() + 86401000)).length, 0);
const summaries = (airDate, runtime) =>
  new Map([["screen:tmdb-series-1", { episode: { season: 1, number: 1, airDate, runtime } }]]);
const pool = eveningPicks(candidates, summaries(today, 30), today);
assert.equal(eveningPicks(candidates, summaries(at(1), 30), today).length, 2);
assert.equal(tonightPicks(eveningPicks(candidates, summaries(today, null), today), slot).length, 2);
assert.deepEqual(
  tonightPicks(pool, slot).map((p) => p.minutes),
  [120, 111, 30],
);
const slots = [slot, eveningWindow(at(1), "20:00", "20:30", clock)];
const draft = suggestWeek(slots, pool, { [today]: "screen:tmdb-movie-2" });
assert.deepEqual(
  draft.map((d) => d.pick.minutes),
  [120, 30],
);
const dates = Array.from({ length: 7 }, (_, i) => at(i));
const moves = moveMissed(scheduled, dates, library, now, []);
assert.deepEqual(
  moves.map((m) => [m.plan.key, m.date]),
  [
    [ep(1), at(1)],
    [ep(2), at(2)],
  ],
);
assert.equal(moveMissed(scheduled, dates, library, now, [ep(1)]).length, 0);
assert.equal(moveMissed(scheduled, [at(6)], library, now, []).length, 0);
const changes = moves.map(({ plan, date }) => ({ key: plan.key, previous: plan.date, date }));
assert(canSchedule(plans, changes));
assert(!canSchedule({ ...plans, other: at(1) }, changes));
assert(!canSchedule({ ...plans, [ep(1)]: at(7) }, changes));
assert(!canSchedule(plans, [changes[0], changes[0]]));
console.log(
  "PASS Eligibility, local clock, overnight cutoff, exact durations, episode order, swaps and stale calendar checks.",
);
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.SCENE_CHROMIUM,
    args: ["--no-sandbox", "--disable-gpu", "--no-proxy-server"],
  });
  const f = await fixture(browser, true),
    p = f.page;
  const b = (name) => p.getByRole("button", { name, exact: true });
  const sync = () =>
    p.waitForFunction(
      () =>
        JSON.parse(localStorage.getItem("scene.library.00000000-0000-4000-8000-000000000001")).pending
          .length === 0,
    );
  const planned = () => ({ ...f.document.preferences.plans });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  f.document = initial;
  p.setDefaultTimeout(5000);
  try {
    await p.goto(origin);
    await p.locator(".mobile-nav button").first().waitFor();
    if (await b("Essential only").isVisible()) await b("Essential only").click();
    await p.locator("nav:visible").getByRole("button", { name: "Calendar", exact: true }).first().click();
    const enter = () => p.locator(".evening-trigger").click();
    await enter();
    await b("Save 3 plans").waitFor();
    assert.equal(await p.locator(".evening-days button:disabled").count(), 2);
    await p.locator(".evening-row select").first().selectOption({ index: 1 });
    assert.equal(new Set(await p.locator(".evening-row strong").allTextContents()).size, 3);
    for (const width of [320, 390, 768, 1280, 390]) {
      await p.setViewportSize({ width, height: 844 });
      await noOverflow(p);
    }
    await b("Finish by").click();
    await p.locator(".evening-settings input").fill(clockLabel(Date.now() + 75 * 60000));
    await p.locator(".evening-row").getByText("The Bear").waitFor();
    assert.equal(await p.locator(".evening-row").count(), 1);
    await b("Missed (2)").click();
    assert.equal(await p.locator(".evening-row").count(), 2);
    await p.locator(".evening-row button").first().click();
    assert.equal(await p.locator(".evening-row").count(), 0);
    await b("Restore skipped (1)").click();
    assert.deepEqual(planned(), plans);
    await b("Move 2 plans").click();
    await sync();
    assert.deepEqual(planned(), { ...plans, [ep(1)]: at(1), [ep(2)]: at(2) });
    await p.locator(".toast.visible button").click();
    await sync();
    assert.deepEqual(planned(), plans);
    await enter();
    await b("Save 3 plans").click();
    await sync();
    assert.equal(Object.keys(planned()).length, 7);
    assert.equal(planned()["screen:tmdb-movie-4"], today);
    assert(Object.hasOwn(planned(), "screen:tmdb-series-1:s1:e1"));
    await p.locator(".toast.visible button").click();
    await sync();
    assert.deepEqual(planned(), plans);
    await enter();
    await b("Save 3 plans").waitFor();
    f.document = applyOperations(f.document, [{ type: "plan", key: ep(3), date: at(1) }]);
    await b("Save 3 plans").click();
    await sync();
    assert.deepEqual(planned(), { ...plans, [ep(3)]: at(1) });
    await p
      .getByText(/Your calendar changed on another device/)
      .first()
      .waitFor();
    assert.deepEqual(errors, []);
    console.log(
      "PASS Mobile and desktop planning, finish time, review before saving, missed dates, single batch undo, cross-device conflicts.",
    );
  } catch (error) {
    console.error(errors, (await p.locator("body").innerText()).slice(-800));
    throw error;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
