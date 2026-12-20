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
const { localDay, libraryItems } = lib("scene-shelf");
const { mergeUpdates } = lib("updates");
const { weeklyDigest } = lib("weekly-digest");
const { addDays } = lib("episode-calendar");
const { titles } = lib("catalogue");
const today = localDay(new Date()), at = n => addDays(today, n);
const show = { ...titles.find(t => t.name === "Severance"), id: "tmdb-tv-421", tmdbId: 421, dataSource: "tmdb" };
const film = titles.find(t => t.name === "Interstellar");
const manga = { id: "kitsu-38", slug: "short-story", name: "Short story", poster: null,
  summary: "A short story.", chapters: 20, volumes: 3, publication: "Ongoing" };
const toggle = value => ({ type: "weekly-digest", value });
const validated = value => validateMutation({ id: "weekly-digest-test", revision: 0, operations: [toggle(value)] });
assert.equal(projectLibrary(emptyLibrary()).weeklyDigest, false);
for (const bad of [1, null, {}, "yes", []]) assert.equal(validated(bad), null);
const base = applyOperations(emptyLibrary(), [
  { type: "onboard", value: true }, { type: "theme", value: "electric-yellow" },
  { type: "auto-availability", value: false }, { type: "gaming", value: true },
  { type: "spoiler-free", value: true }, { type: "service", key: "netflix", value: true },
  { type: "episode", title: show, season: 1, episodes: [1], value: true },
  { type: "manga-progress", manga, fields: { status: "reading", chapters: 5 } },
]);
base.history = [
  { kind: "films", day: at(-6), amount: 1, key: "screen:film", id: "start", at: 1 },
  { kind: "games", day: at(-7), amount: 1, key: "game:old", id: "early", at: 1 },
  { kind: "episodes", day: at(-2), amount: 3, key: "screen:show", id: "ep1", at: 1 },
  { kind: "episodes", day: at(-1), amount: -1, key: "screen:show", id: "ep2", at: 1 },
  { kind: "chapters", day: today, amount: 3.5, key: "manga:book", id: "fraction", at: 1 },
];
const batch = validated(true).mutation;
const enabled = applyMutation(base, batch);
assert.equal(applyMutation(enabled, batch), enabled);
assert(projectLibrary(enabled).weeklyDigest);
assert.equal(projectLibrary(applyOperations(enabled, [toggle(false)])).weeklyDigest, false);
assert.deepEqual(enabled.history, base.history);
const reminders = { reminders: [{ release_id: "release-1", scene_releases: {
  title: show.name, release_date: at(1), active: true, service_key: "netflix" } }] };
const availability = { events: ["one","two"].map(id => ({
  id, title: film, serviceKey: "netflix", detectedAt: at(-1) + "T16:00:00Z" })) };
const updates = mergeUpdates({ reminders, availability }, [], today);
const ep = n => ({ key: "screen:tmdb-series-421", date: at(1), label: "Episode " + n, episode: { season: 1, number: n } });
const ch = n => ({ key: "manga:kitsu-38", date: at(6), chapter: n, label: "Chapter " + n });
const input = { today, items: libraryItems(projectLibrary(base)), history: base.history, historyOff: false,
  hidden: [], dates: [ep(1), ep(2), ep(2), ep(3), ch(5), ch(6), { ...ch(7), date: at(7) }], updates: [...updates, ...updates] };
const result = weeklyDigest(input);
assert.deepEqual(result.counts, { films: 1, series: 0, episodes: 2, games: 0, chapters: 3.5 });
assert.equal(result.upcoming.length, 2);
assert.deepEqual(result.upcoming[0].details, ["Episode 2", "Episode 3", "Announced for Netflix"]);
assert.deepEqual(result.upcoming[1].details, ["Chapter 6"]);
assert.equal(result.recent.length, 1);
assert.equal(result.recent[0].details.length, 1);
assert.equal(weeklyDigest({ ...input, hidden: [film] }).recent.length, 0);
assert(weeklyDigest({ ...input, historyOff: true, dates: [], updates: [] }).empty);
assert(!weeklyDigest({ ...input, historyOff: true }).hasActivity);
assert(weeklyDigest({ ...input, history: [], dates: [], updates: [
  { ...updates[0], date: "2026-02-31" }, { ...updates[1], date: at(-7) }
] }).empty);
console.log("PASS default off, retry, date boundaries, deduplication, correction, hidden titles and quiet weeks");
async function run(engine) {
  const browser = await engine.launch(engine === webkit
    ? { executablePath: webkit.executablePath() }
    : { executablePath: process.env.SCENE_CHROMIUM, args: ["--no-sandbox", "--disable-gpu"] });
  try {
    const f = await fixture(browser, true), p = f.page, errors = [];
    f.document = base;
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
        for (const op of payload.operations) if (!["refresh","weekly-digest"].includes(op.type)) errors.push(op.type);
      }
      return r.fallback();
    });
    const press = (scope, name) => scope.getByRole("button", { name, exact: true }).first().click();
    const dialog = p.locator("dialog[open]").last();
    let calls = 0, fail = false;
    const send = (r, json) => r.fulfill({ json });
    await p.route("**/api/reminders*", r => {
      if (r.request().method() !== "GET") errors.push("Reminder changed");
      return send(r, { ...reminders, endpoints: [], publicKey: null });
    });
    await p.route("**/api/availability-alerts*", r => send(r, { ...availability, enabled: true, automatic: false }));
    await p.route("**/api/title/tmdb-tv-421/calendar?*", r => {
      calls++;
      if (fail) return r.fulfill({status:503,json:{}});
      return send(r, { partial: false, episodes: [1,2].map(number => ({
        number, season: 1, airDate: at(1), name: "Spoiler episode name",
      })) });
    });
    await p.route("**/api/manga?id=38", r => send(r, { chapters: [
      { number: 5, date: today }, { number: 6, date: at(4) }] }));
    const bell = p.getByRole("button", {name: /^Your updates/}).first();
    const visit = async () => {
      await p.goto(origin);
      await bell.click();
      await press(dialog, "Weekly digest");
    };
    const panel = dialog.locator(".wd-content");
    const toggle = dialog.getByRole("switch", { name: "Weekly digest" });
    async function change() {
      const sent = p.waitForResponse(r => r.url() === origin + "/api/library" && r.request().method() === "POST" &&
        r.request().postDataJSON().operations.some(op => op.type === "weekly-digest"));
      await toggle.click();
      assert((await sent).ok());
    }
    await visit();
    assert.equal(await toggle.getAttribute("aria-checked"), "false");
    assert.equal(await panel.count(), 0);
    assert.equal(calls, 0);
    await change();
    await panel.getByText(/Season 1 · Episode 2/).waitFor();
    await panel.getByText("Chapter 6", { exact: true }).waitFor();
    assert.equal(await panel.getByText("Severance", {exact:true}).count(), 1);
    assert.equal(await panel.getByText("Interstellar", {exact:true}).count(), 1);
    assert(!/Spoiler episode name|Episode 1|Chapter 5/.test(await panel.innerHTML()));
    for (const width of [320,390,768,1440]) {
      await p.setViewportSize({width, height:844});
      await noOverflow(p);
      assert(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      assert(await panel.locator("button").evaluateAll(nodes => nodes.every(n => n.offsetHeight >= 44)));
    }
    await p.setViewportSize({width:390, height:844});
    await visit();await panel.getByText(/Season 1 · Episode 2/).waitFor();
    fail = true;await press(panel, "Refresh digest");
    await panel.getByText(/Some dates or updates/).waitFor();
    await panel.getByText("Interstellar",{exact:true}).waitFor();
    fail = false;await press(panel,"Refresh digest");
    await panel.getByText(/Season 1 · Episode 2/).waitFor();
    await change();
    assert.equal(projectLibrary(f.document).weeklyDigest,false);
    assert.equal(await panel.count(),0);
    await press(dialog,"Inbox");await press(dialog,"Reminders");
    await dialog.getByText("Severance",{exact:true}).waitFor();
    await press(dialog,"Streaming");
    assert.equal(await dialog.locator(".updates-list .unread").count(),2);
    assert.deepEqual(f.document.history,base.history);
    assert.deepEqual(errors,[]);
    console.log("PASS",engine.name(),"opt-in, four widths, reload, partial data, retry, opt-out, reminders and unread state");
  } finally { await browser.close(); }
}
(async () => {
  await run(chromium);
  if (process.env.SCENE_TEST_WEBKIT) await run(webkit);
})().catch(e => { console.error(e); process.exitCode = 1; });
