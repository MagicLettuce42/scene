// Run with a compiled fixture library against the isolated local Worker.
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium, webkit } = require(process.env.SCENE_PLAYWRIGHT_PATH || "playwright");
const { fixture, origin, noOverflow } = require("./mobile-flows.cjs");
const lib = name => require(path.resolve(process.argv[2], "lib", name + ".js"));
const { applyOperations, applyMutation, projectLibrary, validateMutation, titleKey, emptyLibrary } = lib("library-state");
const { libraryItems, localDay } = lib("scene-shelf");
const { rescueCandidates } = lib("watchlist-rescue");
const { consentKey, policyVersion } = lib("privacy-consent");
const { addDays } = lib("episode-calendar");
const today = localDay(new Date());
const date = days => addDays(today, days);
const film = { id: "rescue1", name: "First pick", kind: "movie", year: 2024, genres: [], offers: [], poster: null, summary: "", runtime: 90 };
const series = { ...film, kind: "series", id: "rescue2", name: "Next series" };
const manga = { id: "kitsu-67", name: "First volume", slug: "first-volume", poster: null,
  summary: "", publication: "current", chapters: 10, volumes: 1 };
const key = "screen:" + titleKey(film);
const save = (title, saved = true) => ({ type: "title", title, fields: { saved } });
const queue = (doc, day = today) => {
  const library = projectLibrary(doc);
  return rescueCandidates(libraryItems(library), library, day);
};
let sequence = 0;
const mutation = (operations, age = 0) => {
  const day = date(-age), at = age ? Date.parse(day + "T12:00:00Z") : Date.now();
  return validateMutation({ revision: 0, id: "rescue-batch-" + (++sequence), day, at, operations }).mutation;
};
const base = applyOperations(emptyLibrary(), [
  { type: "onboard", value: true }, { type: "theme", value: "electric-yellow" },
  { type: "auto-availability", value: false }, { type: "gaming", value: true },
  save({ ...film, id: "old", name: "Legacy bookmark", checked: "2010-01-01" }),
]);
const batch = mutation([save(film)], 90), doc = applyMutation(base, batch);
assert.deepEqual(queue(doc).waiting.map(i => i.name), ["First pick"]);
assert.deepEqual(queue(doc).undated.map(i => i.name), ["Legacy bookmark"]);
assert.equal(queue(doc, date(-1)).waiting.length, 0);
assert.equal(applyMutation(doc, batch), doc);
assert.equal(queue(applyMutation(base, mutation([{ ...save(film), import: true }], 120))).undated.length, 2);
const refreshed = applyMutation(doc, mutation([save(film), { type: "refresh", title: { ...film, checked: today } }]));
assert.equal(projectLibrary(refreshed).saveRecords[key].savedOn, date(-90));
const snoozed = applyMutation(doc, mutation([{ type: "rescue", key, until: date(30) }]));
assert.equal(queue(snoozed, date(29)).waiting.length, 0);
assert.equal(queue(snoozed, date(30)).waiting.length, 1);
assert.equal(queue(doc).waiting.length, 1);
const removed = applyMutation(snoozed, mutation([save(film, false)]));
assert.equal(projectLibrary(removed).saveRecords[key], undefined);
assert.deepEqual(projectLibrary(applyMutation(removed, mutation([save(film)]))).saveRecords[key], { savedOn: today });
for (const fields of [{ hidden: true }, { watched: true }])
  assert.equal(queue(applyMutation(doc, mutation([{ type: "title", title: film, fields }]))).waiting.length, 0);
const mixed = applyMutation(doc, mutation([
  save(series), { type: "game-status", id: "astro-bot", value: "later" },
  { type: "manga-progress", manga, fields: { status: "planned" } },
], 110));
assert.equal(queue(mixed).waiting.length, 4);
assert.equal(queue(mixed).waiting.at(-1).key, key);
const inUse = applyMutation(mixed, mutation([
  { type: "plan", key: "screen:rescue2:s1:e2", date: today }, { type: "plan", key, date: date(2) },
  { type: "game-status", id: "astro-bot", value: "playing" },
  { type: "manga-progress", manga, fields: { chapters: 1 } },
]));
assert.equal(queue(inUse).waiting.length, 0);
const removals = queue(mixed).waiting.map(item => ({
  type: "rescue-remove", key: item.key, savedOn: projectLibrary(mixed).saveRecords[item.key].savedOn,
}));
assert.equal(queue(applyMutation(mixed, mutation(removals))).waiting.length, 0);
assert.deepEqual(projectLibrary(applyMutation(inUse, mutation(removals))), projectLibrary(inUse));
assert.equal(queue(applyMutation(doc, mutation([{ type: "rescue-remove", key, savedOn: null }]))).waiting.length, 1);
for (const patch of [{ key: "__proto__" }, { until: "2027-02-30" }, { restoreDate: date(-120) }]) {
  assert.equal(validateMutation({ revision: 0, id: "rescue-invalid", operations: [{ type: "rescue", key, until: date(1), ...patch }] }), null);
}
console.log("PASS save dates, 90-day boundary, refresh, imports, snooze expiry, re-save, watched, hidden, planned and mixed formats");
async function run(engine) {
  const browser = await engine.launch(engine === webkit
    ? { executablePath: webkit.executablePath() }
    : { executablePath: process.env.SCENE_CHROMIUM, args: ["--no-sandbox", "--disable-gpu"] });
  try {
    const f = await fixture(browser, true), p = f.page, errors = [];
    f.document = doc;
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
    const panel = p.locator(".rescue");
    const press = name => panel.getByRole("button", { name, exact: true }).click();
    const undo = () => p.locator(".toast.visible").getByRole("button", { name: "Undo" }).click();
    const synced = async check => {
      for (let i = 0; i < 90 && !check(projectLibrary(f.document)); i++) await p.waitForTimeout(60);
      assert(check(projectLibrary(f.document)), "Fixture failed to sync");
    };
    await p.route("**/api/library", async route => {
      if (route.request().method() === "POST" && !validateMutation(route.request().postDataJSON())) {
        errors.push("Invalid server mutation");
        return route.fulfill({ status: 400 });
      }
      return route.fallback();
    });
    const open = async () => {
      await p.goto(origin);
      await p.locator("nav:visible").getByRole("button", { name: "Library", exact: true }).first().click();
      await p.locator('[aria-label="Library view"]').getByRole("button", { name: "Saved", exact: true }).click();
      await panel.locator(".rescue-toggle").click();
    };
    await open();
    await panel.getByText("Saved 90 days ago").waitFor();
    await press("Undated · 1"); await panel.locator(".rescue-title strong").getByText("Legacy bookmark").waitFor();
    await press("90+ days · 1");
    for (const width of [320, 390, 768, 1440]) {
      await p.setViewportSize({ width, height: 844 });
      await noOverflow(p);
      assert(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      assert(await panel.locator("button").evaluateAll(nodes => nodes.every(n => n.offsetHeight >= 44)));
    }
    await p.setViewportSize({ width: 390, height: 844 });
    assert.equal(f.writes, 0);
    await press("Plan");
    await panel.getByLabel("Plan for").fill(date(-1));
    assert(await panel.getByRole("button", { name: "Add to calendar" }).isDisabled());
    await panel.getByLabel("Plan for").fill(date(2));
    await press("Add to calendar");
    await synced(l => l.plans[key] === date(2));
    await undo(); await synced(l => !l.plans[key]);
    await press("Snooze 30 days"); await synced(l => l.saveRecords[key]?.snoozedUntil === date(30));
    await undo(); await synced(l => !l.saveRecords[key].snoozedUntil);
    await press("Remove"); await press("Cancel");
    await press("Remove"); await press("Remove from Saved");
    await synced(l => l.saved.length === 1 && !l.saveRecords[key]);
    await undo(); await synced(l => l.saved.length === 2 && l.saveRecords[key]?.savedOn === date(-90));
    await open();
    await panel.getByText("Saved 90 days ago").waitFor();
    assert.deepEqual(errors, []);
    console.log("PASS", engine.name(), "four widths, plan, snooze, remove, undo and reload with original save date");
  } finally { await browser.close(); }
}
(async () => {
  await run(chromium);
  if (process.env.SCENE_TEST_WEBKIT) await run(webkit);
})().catch(e => { console.error(e); process.exitCode = 1; });
