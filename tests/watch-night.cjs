// Run with the same isolated Worker and compiled modules as search-and-services.cjs.
const assert = require("node:assert/strict"),
  path = require("node:path");
const { chromium } = require(process.env.SCENE_PLAYWRIGHT_PATH || "playwright");
const { fixture, origin, noOverflow } = require("./mobile-flows.cjs");
const lib = (name) => require(path.resolve(process.argv[2], "lib", name + ".js"));
const { applyOperations, emptyLibrary, projectLibrary } = lib("library-state");
const { subscriptionSummary, pauseImpact } = lib("subscriptions");
const { availableFilms, doubleBill, planFor, planKey } = lib("watch-night");
const { titles } = lib("catalogue");
const { localDay } = lib("scene-shelf");
const { addDays } = lib("episode-calendar");
const today = localDay(new Date()),
  tomorrow = addDays(today, 1);
function sample(name, id, ...keys) {
  const t = titles.find((t) => t.name === name);
  return {
    ...t,
    tmdbId: id,
    id: "tmdb-" + t.kind + "-" + id,
    poster: origin + t.poster,
    availabilityRegion: "GB",
    live: true,
    checked: new Date().toISOString(),
    offers: keys.map((key) => ({ key, name: key, type: "sub", url: "https://example.invalid" })),
  };
}
const saved = [
  sample("The Grand Budapest Hotel", 1, "netflix", "disney"),
  sample("The Wild Robot", 2, "disney"),
  sample("Knives Out", 3, "netflix"),
  sample("Dune", 4, "prime"),
  sample("The Bear", 5, "netflix"),
  sample("Paddington 2", 6, "disney"),
];
const selected = ["netflix", "disney", "prime"];
const document = applyOperations(emptyLibrary(), [
  { type: "onboard", value: true },
  { type: "theme", value: "daylight" },
  ...selected.map((key) => ({ type: "service", key, value: true })),
  ...saved.map((title) => ({ type: "title", title, fields: { saved: true } })),
  { type: "plan", key: planKey(saved[3]), date: tomorrow },
  { type: "service-cost", key: "netflix", region: "GB", value: { amount: 1000, cycle: "month" } },
  { type: "service-cost", key: "disney", region: "GB", value: { amount: 9999, cycle: "year" } },
]);
const library = projectLibrary(document);
const testFilms = availableFilms(library);
assert.equal(testFilms.length, 4);
assert.ok(!testFilms.some((f) => f.title.name === "Dune"));
assert.equal(doubleBill(testFilms, 211, 0), null);
assert.equal(doubleBill(testFilms, 212, 0).minutes, 212);
assert.deepEqual(
  doubleBill(testFilms, 212, 0).films.map((f) => f.service),
  ["disney", "disney"],
);
for (let limit = 0; limit <= 300; limit += 3) {
  const count = testFilms.flatMap((a, i) =>
    testFilms.slice(i + 1).filter((b) => !limit || a.minutes + b.minutes + 10 <= limit),
  ).length;
  const result = doubleBill(testFilms, limit, 0);
  assert.equal(result?.count || 0, count);
  const seen = new Set();
  for (let i = 0; i < count; i++) {
    const bill = doubleBill(testFilms, limit, i);
    assert.ok(!limit || bill.minutes <= limit);
    seen.add(
      bill.films
        .map((f) => f.title.id)
        .sort()
        .join(","),
    );
  }
  assert.equal(seen.size, count);
  if (count) assert.deepEqual(result, doubleBill(testFilms, limit, count));
}
const one = saved[0];
for (const change of [
  { runtime: null },
  { runtime: 0 },
  { runtime: -1 },
  { availabilityRegion: "US" },
  { offers: [{ ...one.offers[0], type: "rent" }] },
  { offers: [] },
]) {
  assert.equal(availableFilms({ ...library, saved: [{ ...one, ...change }] }).length, 0);
}
for (const field of ["hidden", "watched"])
  assert.equal(availableFilms({ ...library, feedback: [{ title: one, [field]: true }] }).length, 3);
assert.equal(availableFilms({ ...library, saved: [one, { ...one }] }).length, 1);
assert.equal(planFor(saved[4], { [planKey(saved[4]) + ":s1:e1"]: today }).episodes, true);
const snapshot = subscriptionSummary("GB", selected, library.serviceCosts, saved, today);
const baseline = JSON.stringify(snapshot);
let paused = pauseImpact(snapshot, ["netflix"]);
assert.deepEqual([paused.saving, paused.annual, paused.lost.length, paused.remaining], [12000, 9999, 2, 4]);
assert.deepEqual(paused.retained[0].providers, ["disney"]);
paused = pauseImpact(snapshot, ["netflix", "disney", "netflix"]);
assert.deepEqual([paused.saving, paused.annual, paused.lost.length, paused.remaining], [21999, 0, 5, 1]);
assert.equal(pauseImpact(snapshot, selected).unpriced, 1);
assert.equal(pauseImpact(snapshot, []).remaining, 6);
assert.equal(JSON.stringify(snapshot), baseline);
console.log(
  "PASS Every pair and time boundary, saved availability, duplicate and scheduled exclusions, annual savings and overlapping listings.",
);
async function synced(fn) {
  for (let i = 0; i < 65; i++) {
    if (fn()) return;
    await new Promise((r) => setTimeout(r, 70));
  }
  assert.ok(fn(), "Fixture did not sync");
}
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.SCENE_CHROMIUM || "/usr/bin/chromium",
    args: ["--no-sandbox", "--disable-gpu", "--no-proxy-server"],
  });
  const f = await fixture(browser, true),
    p = f.page;
  f.document = document;
  const state = () => projectLibrary(f.document);
  const b = (name) => p.getByRole("button", { name, exact: true });
  const nav = (name) => p.locator("nav:visible").getByRole("button", { name, exact: true }).first().click();
  const errors = [],
    writes = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(4600);
  await p.emulateMedia({ reducedMotion: "reduce" });
  async function widths(name, selector) {
    for (const width of [320, 390, 1280, 390]) {
      await p.setViewportSize({ width, height: 844 });
      await p.locator(selector).scrollIntoViewIfNeeded();
      await noOverflow(p);
      assert.equal(
        await p
          .locator("dialog[open]," + selector)
          .evaluateAll((list) => list.some((el) => el.scrollWidth > el.clientWidth + 1)),
        false,
        name + width,
      );
      if (process.env.SCENE_CAPTURES && width !== 320)
        await p.screenshot({ path: path.join(process.env.SCENE_CAPTURES, name + width + ".png") });
    }
  }
  try {
    await p.route("**/api/friends", (route) => {
      if (route.request().method() !== "GET") writes.push(route.request().method());
      return route.fulfill({
        json: {
          friends: [
            {
              id: "friend",
              name: "Sam",
              sharing: true,
              sharedByThem: true,
              following: true,
              common: ["series:5", "movie:4"],
              receiving: false,
            },
          ],
          picks: [],
          invite: null,
        },
      });
    });
    await p.goto(origin);
    await p.locator(".mobile-nav button").first().waitFor();
    if (await b("Essential only").isVisible()) await b("Essential only").click();
    await nav("Search");
    await b("Filters and services").click();
    await b("Manage my services").click();
    await p.locator(".sub-heading").click();
    const previous = f.writes;
    await b("Test a pause").click();
    const pause = (name) => p.locator(".pause-services button").filter({ hasText: name }).click();
    await pause("Netflix");
    assert.equal(await p.locator(".impact-title").count(), 3);
    assert.match(await p.locator(".impact-summary").innerText(), /4 of 6/);
    await widths("compare", ".service-compare");
    await pause("Disney+");
    assert.match(await p.locator(".impact-summary").innerText(), /1 of 6/);
    assert.equal(await p.locator(".impact-title").count(), 5);
    await b("Reset comparison").click();
    await b("Overview").click();
    await b("Done").click();
    await b("Close filters").click();
    assert.equal(f.writes, previous);
    await nav("Library");
    await b("Saved").click();
    await p.locator(".bill-toggle").click();
    await b("3 hrs").click();
    await p.locator(".bill-empty").waitFor();
    await b("4 hrs").click();
    const names = () => p.locator(".bill-pair strong").allTextContents();
    const before = await names();
    await b("Another pair").click();
    const chosen = await names();
    assert.notDeepEqual(chosen, before);
    await widths("bill", ".double-bill");
    await p.getByLabel("Watch date").fill(addDays(today, -1));
    assert.ok(await b("Add both to calendar").isDisabled());
    await p.getByLabel("Watch date").fill(today);
    await b("Add both to calendar").click();
    await synced(() => Object.keys(state().plans).length === 3);
    assert.equal(state().plans[planKey(saved[3])], tomorrow);
    chosen.forEach((name) => assert.equal(state().plans[planKey(saved.find((t) => t.name === name))], today));
    await p.locator(".toast.visible button").click();
    await synced(() => Object.keys(state().plans).length === 1);
    await b("Friends").click();
    await b("45 min").click();
    await b("Plan a night").click();
    await widths("friendsnight", ".together");
    await p.getByLabel("Watch date").fill(tomorrow);
    await b("Add to my calendar").click();
    await p.locator(".night-confirm").waitFor();
    await synced(() => state().plans[planKey(saved[4])] === tomorrow);
    assert.deepEqual(writes, []);
    await b("Close").first().click();
    await nav("Calendar");
    await p.locator(".calendar-panel").getByText("The Bear", { exact: true }).first().waitFor();
    assert.deepEqual(errors, []);
    assert.deepEqual(state().selected, library.selected);
    console.log(
      "PASS Service simulation leaves settings alone, two-film plan and Undo, private friend plans in Calendar and responsive controls.",
    );
  } catch (e) {
    console.error(errors, (await p.locator("body").innerText()).slice(-650));
    throw e;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
