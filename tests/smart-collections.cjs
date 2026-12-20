// Use the same compiled fixtures and isolated account as mobile-flows.cjs.
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium, webkit } = require(process.env.SCENE_PLAYWRIGHT_PATH || "playwright");
const { fixture, origin, noOverflow } = require("./mobile-flows.cjs");
const lib = name => require(path.resolve(process.argv[2], "lib", name + ".js"));
const { applyOperations, projectLibrary, validateMutation, titleKey, emptyLibrary } = lib("library-state");
const { libraryItems } = lib("scene-shelf");
const { matchReason } = lib("smart-collections");
const { consentKey, policyVersion } = lib("privacy-consent");
const [id, manual] = ["a", "b"].map(c => c.repeat(36));
const rules = { format: "movie", stage: "saved", minutes: 90, onServices: true };
const create = { type: "smart-collection", action: "create", name: "Short films", rules, id };
const valid = op => validateMutation({ revision: 0, id: "smart-collection-test", operations: [op] });
assert.ok(valid(create));
for (const patch of [{ name: " " }, { id: "__proto__" }, { action: "delete" }, { rules: null }])
  assert.equal(valid({ ...create, ...patch }), null);
for (const bad of [{ stage: "active" }, { format: "manga" }, { format: "toString" }, { minutes: -1 },
  { genre: ["Drama"] }, { platform: "ps5" }, { titleIds: [] }, { onServices: "yes" }])
  assert.equal(valid({ ...create, rules: { ...rules, ...bad } }), null);
const offer = { key: "netflix", name: "Netflix", type: "sub", url: "https://example.invalid" };
const film = { id: "film90", kind: "movie", name: "Short story", genres: ["Drama"], runtime: 90,
  year: 2024, offers: [offer], availabilityRegion: "GB", poster: null, summary: "" };
const manga = { id: "kitsu-67", name: "Reading test", slug: "reading-test", poster: null,
  summary: "", publication: "current", chapters: 10, volumes: 1 };
const add = title => ({ type: "title", title, fields: { saved: true } });
const base = applyOperations(emptyLibrary(), [
  { type: "onboard", value: true }, { type: "theme", value: "electric-yellow" },
  { type: "service", key: "netflix", value: true }, { type: "gaming", value: true },
  { type: "auto-availability", value: false },
  { type: "game-status", id: "astro-bot", value: "playing" },
  { type: "manga-progress", manga, fields: { status: "reading" } },
  add(film), add({ ...film, id: "unknown", name: "Unknown", runtime: null }),
  add({ ...film, id: "long", name: "Long story", runtime: 91 }),
  add({ ...film, id: "rent", name: "Rental", offers: [{ ...offer, type: "rent" }] }),
  add({ ...film, id: "series", kind: "series", name: "Show" }),
  { type: "collection", action: "create", id: manual, name: "Handpicked" },
  { type: "collection-member", id: manual, key: titleKey(film), value: true },
]);
const doc = applyOperations(base, [create]);
const results = (source, filters = rules) => {
  const l = projectLibrary(source);
  return libraryItems(l).map(i => matchReason(i, filters, l.selected)).filter(Boolean);
};
assert.deepEqual(results(doc), ["Film · Unwatched · 90 min · Netflix"]);
assert.equal(results(applyOperations(doc, [{ type: "region", value: "US" }])).length, 0);
assert.equal(results(applyOperations(doc, [{ type: "service", key: "netflix", value: false }])).length, 0);
assert.equal(results(doc, { ...rules, genre: "Comedy" }).length, 0);
assert.equal(results(doc, { format: "series", stage: "saved", onServices: true }).length, 1);
assert.equal(results(doc, { format: "game", stage: "active", platform: "ps5" }).length, 1);
assert.equal(results(doc, { format: "game", stage: "active", platform: "pc" }).length, 0);
assert.equal(results(doc, { format: "manga", stage: "active" }).length, 1);
const changed = applyOperations(doc, [
  { type: "title", title: film, fields: { watched: true } },
  { type: "manga-progress", manga, fields: { status: "paused" } },
  { type: "collection-member", id, key: titleKey(film), value: true },
  { ...create, id: manual, action: "edit" },
]);
assert.equal(results(changed).length, 0);
assert.equal(results(changed, { format: "manga", stage: "paused" }).length, 1);
assert.equal(results(changed, { format: "manga", stage: "saved" }).length, 0);
assert.deepEqual(changed.preferences.collections[manual], base.preferences.collections[manual]);
assert.deepEqual(changed.preferences.collections[id].members, {});
const removed = applyOperations(changed, [{ type: "collection", action: "delete", id }, create, { ...create, action: "edit" }]);
assert.equal(projectLibrary(removed).collections.length, 1);
assert.deepEqual(removed.entries, changed.entries);
assert.throws(() => applyOperations(base, Array.from({ length: 20 }, (_, i) => ({ ...create, id: String(i).padStart(36, "0") }))), /20 collections/);
console.log("PASS smart rules, automatic membership, region, services, progress, manual collections, stale edits and limits");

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
    const btn = name => p.getByRole("button", { name, exact: true }).first();
    const visit = async () => {
      await p.goto(origin);
      await p.locator("nav:visible").getByRole("button", { name: "Library", exact: true }).first().click();
      await btn("Collections").click();
      await p.locator(".collection-tiles").getByText("Handpicked").waitFor();
    };
    const sync = async check => {
      for (let n = 0; n < 100 && !check(projectLibrary(f.document).collections); n++) await p.waitForTimeout(50);
      assert(check(projectLibrary(f.document).collections), "Saved fixture state");
    };
    const count = name => p.locator(".smart-summary strong").getByText(name, { exact: true }).waitFor();
    const pick = (label, value) => p.getByRole("combobox", { name: label, exact: true }).selectOption(value);
    await visit();
    await btn("Smart collection").click();
    await count("1 match");
    for (const width of [320, 390, 768, 1440]) {
      await p.setViewportSize({ width, height: 844 });
      await noOverflow(p);
      assert(await p.locator(".smart-builder").evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      assert((await btn("Save smart collection").boundingBox()).height >= 44);
      if (process.env.SCENE_CAPTURES) await p.screenshot({ path: path.join(process.env.SCENE_CAPTURES, engine.name() + "-smart-" + width + ".png") });
    }
    await p.setViewportSize({ width: 390, height: 844 });
    await pick("Runtime", "105"); await count("2 matches");
    await p.getByRole("switch", { name: "On my services" }).click(); await count("3 matches");
    await pick("Runtime", "90"); await p.getByRole("switch", { name: "On my services" }).click();
    await p.getByLabel("Collection name").fill("Quick picks");
    assert.equal(f.writes, 0);
    await btn("Save smart collection").click();
    await p.getByText("Film · Unwatched · 90 min · Netflix", { exact: true }).waitFor();
    await sync(cs => cs.length === 2);
    assert.deepEqual(projectLibrary(f.document).collections.find(c => c.rules).rules, rules);
    await visit();
    await p.locator(".collection-tiles").getByText("Quick picks").click();
    await btn("Edit rules").click();
    await pick("Format", "game"); await pick("Status", "active"); await pick("Platform", "ps5");
    await count("1 match");
    await p.getByLabel("Collection name").fill("Currently playing");
    await btn("Save changes").click();
    await p.getByText("Game · Playing · PS5", { exact: true }).waitFor();
    await sync(cs => cs.some(c => c.rules?.platform === "ps5"));
    await btn("Edit rules").click();
    await pick("Format", "manga"); await count("1 match");
    await pick("Status", "paused"); await count("0 matches");
    await btn("Cancel").click();
    await p.getByText("Game · Playing · PS5", { exact: true }).waitFor();
    await btn("Edit rules").click(); await btn("Delete collection").click(); await btn("Confirm deletion").click();
    await sync(cs => cs.length === 1);
    assert.deepEqual(projectLibrary(f.document).collections, projectLibrary(base).collections);
    assert.deepEqual(f.document.entries, base.entries);
    assert.deepEqual(errors, []);
    console.log("PASS", engine.name(), "create, persist, edit, cancel and delete, four widths, manual titles preserved");
  } finally { await browser.close(); }
}
(async () => {
  await run(chromium);
  if (process.env.SCENE_TEST_WEBKIT) await run(webkit);
})().catch(e => { console.error(e); process.exitCode = 1; });
