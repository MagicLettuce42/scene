// Run against the local Worker with compiled fixtures. No live identities or account writes.
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium, webkit } = require(process.env.SCENE_PLAYWRIGHT_PATH || "playwright");
const { fixture, origin, noOverflow } = require("./mobile-flows.cjs");
const lib = name => require(path.resolve(process.argv[2], "lib", name + ".js"));
const { consentKey, policyVersion } = lib("privacy-consent");
const { titles } = lib("catalogue");
const { applyOperations, applyMutation, projectLibrary, emptyLibrary, validateMutation, titleKey, cleanTitle } = lib("library-state");
const { notesFor, maxProgressNotes } = lib("progress-notes");
const series = { ...titles.find(t => t.name === "Severance"), id: "tmdb-tv-421", tmdbId: 421, dataSource: "tmdb" };
const manga = { id: "kitsu-38", slug: "short-story", name: "Short story", poster: null,
  summary: "A short story.", chapters: 20, volumes: 3, publication: "Finished" };
const point = { kind: "episode", id: titleKey(series), season: 1, episode: 2 };
const checkpoint = { kind: "game", id: "split-fiction", checkpoint: "Clock tower" };
const chapter = { kind: "chapter", id: manga.id, chapter: 7.5 };
const operation = (point, text) => ({ type: "progress-note", point, text });
const valid = op => validateMutation({ id: "episode-note-test", revision: 0, operations: [op] });
for (const p of [point, chapter, checkpoint, { ...point, season: 0 }]) assert.ok(valid(operation(p, "A reminder")));
for (const p of [null, {}, { ...point, episode: 0 }, { ...point, season: -1 }, { ...point, episode: 1.25 },
  { ...chapter, chapter: 1.04 }, { ...chapter, chapter: "2" }, { ...chapter, id: "other" },
  { ...checkpoint, checkpoint: " " }, { ...checkpoint, checkpoint: "x".repeat(61) }, { ...checkpoint, id: "unknown" }])
  assert.equal(valid(operation(p, "Reminder")), null);
for (const bad of [" ", 3, {}, "x".repeat(601)]) assert.equal(valid(operation(point, bad)), null);

const base = applyOperations(emptyLibrary(), [
  { type: "onboard", value: true }, { type: "theme", value: "electric-yellow" },
  { type: "auto-availability", value: false }, { type: "service", key: "netflix", value: true },
  { type: "gaming", value: true }, { type: "spoiler-free", value: true },
  { type: "title", title: series, fields: { saved: true } },
  { type: "review", title: series, fields: { note: "Original review", rating: 4 } },
  { type: "game-status", id: checkpoint.id, value: "playing" },
  { type: "manga-progress", manga, fields: { status: "reading", chapters: 7.5 } },
]);
const changed = applyOperations(base, [
  operation(point, "Private reminder"), operation({ ...point, episode: 1 }, "Earlier episode"),
  operation(checkpoint, "Secret level"), operation(chapter, "Current chapter"),
  operation({ ...chapter, chapter: 8 }, "A later chapter"),
]);
const notes = projectLibrary(JSON.parse(JSON.stringify(changed))).progressNotes;
assert.equal(notesFor({ ...point, progress: { tracking: true, episodes: { 1: { 1: true } } } }, notes)[0].text, "Private reminder");
assert.equal(notesFor({ ...chapter, read: 7.5 }, notes)[0].text, "Current chapter");
assert.equal(notesFor({ ...chapter, id: "kitsu-39" }, notes).length, 0);
assert.deepEqual(projectLibrary(base).progressNotes, []);
assert.deepEqual(changed.entries, base.entries);
assert.deepEqual(changed.manga, base.manga);
assert.deepEqual(changed.games, base.games);
assert(!JSON.stringify(cleanTitle({ ...series, progressNotes: notes })).includes("Private reminder"));
const batch = valid(operation({ ...checkpoint, checkpoint: "clock   tower" }, "Updated")).mutation;
const edit = applyMutation(changed, batch);
assert.equal(applyMutation(edit, batch), edit);
assert.equal(projectLibrary(edit).progressNotes.length, 5);
assert.equal(projectLibrary(edit).progressNotes[0].text, "Updated");
assert.equal(projectLibrary(applyOperations(edit, [operation(checkpoint, null)])).progressNotes.length, 4);
const full = { ...base, preferences: { progressNotes: Array.from({ length: maxProgressNotes }, (_, i) =>
  ({ point: { ...chapter, chapter: i + 1 }, text: "Full" })) } };
assert.throws(() => applyOperations(full, [operation(point, "One more")]), /make room/);
console.log("PASS note validation, position matching, independent progress, private title data, limits and retries");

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
        for (const op of payload.operations) if (!["refresh","progress-note"].includes(op.type)) errors.push(op.type);
      }
      return r.fallback();
    });
    await p.route("**/api/title/**", r => {
      const url = new URL(r.request().url());
      if (url.pathname.includes("/episodes")) return r.fallback();
      return r.fulfill({ json: url.pathname.includes("extras") ? { cast: [], directors: [], recommendations: [] } : { title: series } });
    });
    const press = (scope, name) => scope.getByRole("button", { name, exact: true }).first().click();
    const nav = name => press(p.locator("nav:visible"), name);
    const dialog = p.locator("dialog[open]").last();
    const panel = dialog.locator(".progress-notes");
    const save = async (text, button = "Save note") => {
      if (text) await panel.getByRole("textbox", {name:"Progress note", exact:true}).fill(text);
      const sent = p.waitForResponse(r => r.url() === origin + "/api/library" && r.request().method() === "POST" && r.request().postDataJSON().operations.some(op => op.type === "progress-note"));
      await press(panel, button);
      assert((await sent).ok());
    };
    const fit = async () => {
      for (const width of [320, 390, 768, 1440]) {
        await p.setViewportSize({width, height: 844});
        await noOverflow(p);
        assert(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
        assert(await panel.locator("button").evaluateAll(nodes => nodes.every(n => n.offsetHeight >= 44)));
      }
      await p.setViewportSize({width: 390, height: 844});
    };
    const visit = async () => {
      await p.goto(origin); await nav("Library");
      await press(p, "Film & TV watchlist");
      await p.getByRole("button", { name: /^View Severance,/ }).first().click();
      await panel.waitFor();
    };
    await visit();
    await press(dialog, "Track episodes");
    const toggle = dialog.locator(".episode-toggle");
    if (await toggle.getAttribute("aria-expanded") === "false") await toggle.click();
    await press(dialog, "Progress note for season 1, episode 2");
    assert.equal(await panel.getByLabel("Episode", {exact:true}).inputValue(), "2");
    await fit();
    assert.deepEqual(projectLibrary(f.document).progressNotes, []);
    await save("Private episode reminder");
    assert(!(await panel.innerHTML()).includes("Private episode reminder"));
    await press(panel, "Show note"); await panel.getByText("Private episode reminder").waitFor();
    await press(panel, "Edit note"); await save("Edited episode reminder");
    await press(panel, "Add note"); await save("Episode one");
    await fit();
    await press(panel, "Next note"); await panel.getByText("Season 1 · Episode 2").waitFor();
    assert(!(await panel.innerHTML()).includes("Edited episode reminder"));
    await visit();
    await press(panel, "Show note"); await panel.getByText("Episode one").waitFor();
    await press(panel, "Delete note"); await press(panel, "Keep note");
    await press(panel, "Delete note"); await save(null, "Confirm deletion");
    await panel.getByText("Season 1 · Episode 2").waitFor();
    await press(dialog, "Close dialog");
    await nav("Library");
    await press(p, "Update Split Fiction");
    await press(panel, "Add note"); await panel.getByLabel("Checkpoint").fill("Clock tower");
    await save("Secret checkpoint");
    assert(!/Clock tower|Secret checkpoint/.test(await panel.innerHTML()));
    await press(panel, "Show note"); await panel.getByText("Clock tower").waitFor();
    await press(dialog, "Game details for Split Fiction"); await panel.getByRole("button", {name:"Show note"}).waitFor();
    assert(!/Clock tower|Secret checkpoint/.test(await panel.innerHTML()));
    await press(dialog, "Close dialog"); await press(dialog, "Close");
    await press(p, "Update Short story"); await press(panel, "Add note");
    assert.equal(await panel.getByLabel("Chapter", {exact:true}).inputValue(), "7.5");
    await save("Private chapter");
    await panel.getByText("Chapter 7.5").waitFor();
    const state = projectLibrary(f.document);
    assert.equal(state.progressNotes.length, 3);
    assert.equal(state.reviews[0].note, "Original review");
    assert.equal(state.tracking.length, 0);
    assert.deepEqual(state.games, projectLibrary(base).games);
    assert.deepEqual(state.manga, projectLibrary(base).manga);
    assert.deepEqual(errors, []);
    console.log("PASS", engine.name(), "episode shortcut, save, edit, delete, reload, hidden checkpoints, chapter defaults and four widths");
  } finally { await browser.close(); }
}
(async () => {
  await run(chromium);
  if (process.env.SCENE_TEST_WEBKIT) await run(webkit);
})().catch(e => { console.error(e); process.exitCode = 1; });
