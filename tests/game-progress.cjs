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
const { playTime, progressDiff, platformChoices, gameProgressLabel } = lib("game-progress");
const id = "split-fiction", guide = "gta-vi";
const op = (fields, game = id) => ({ type: "game-progress", id: game, fields });
const validated = update => validateMutation({ id: "gaming-progress-test", revision: 1, operations: [update] });
const base = applyOperations(emptyLibrary(), [
  { type: "onboard", value: true }, { type: "theme", value: "electric-yellow" },
  { type: "auto-availability", value: false }, { type: "gaming", value: true },
  { type: "game-status", id, value: "playing" }, { type: "game-status", id: guide, value: "playing" },
  { type: "game-platform", key: "ps5", value: true },
  { type: "progress-note", point: { kind: "game", id, checkpoint: "Tower" }, text: "At the lift" },
  { type: "guide-progress", guide, values: { m1: 1, t1: 1, x1: 1, x2: 1 } },
  op({ platform: "Xbox Series X|S", percent: 5 }, guide),
]);
const progress = doc => projectLibrary(doc).gameProgress;
const stats = { platform: "PS5", minutes: 645, percent: 0 };
assert.deepEqual(progress(emptyLibrary()), {});
for (const fields of [stats, { percent: 100 }, { minutes: 0 }, { platform: null }, { minutes: 5999999 }])
  assert(validated(op(fields)));
for (const fields of [{}, [], null, { minutes: 6000000 }, { minutes: -1 }, { minutes: 5.1 },
  { percent: 102 }, { percent: -1 }, { percent: "5" }, { percent: 2.6 }, { percent: NaN }, { platform: [] },
  { platform: " " }, { platform: "\nPC" }, { platform: "x".repeat(61) }, { minutes: 9, name: "Extra" },
  JSON.parse('{"__proto__":null}')]) assert.equal(validated(op(fields)), null);
assert.equal(validated(op(stats, "unknown-game")), null);
assert.deepEqual(platformChoices({platformNames: ["PS4", "PC"], platforms: []}, "PS5"), ["PS4", "PC", "PS5"]);
assert.equal(playTime(0), "0h");
assert.equal(playTime(45), "45m");
assert.equal(gameProgressLabel(stats), "0% · 10h 45m · PS5");
const batch = validated(op(stats)).mutation;
const added = applyMutation(base, batch);
assert.equal(applyMutation(added, batch), added);
assert.deepEqual(progress(added)[id], stats);
assert.equal(progress(base)[id], undefined);
const patch = progressDiff(stats, { ...stats, minutes: 660 });
assert.deepEqual(patch, { minutes: 660 });
const synced = applyOperations(added, [op({ percent: 100 }), op(patch), op({ platform: null })]);
assert.deepEqual(progress(synced)[id], { minutes: 660, percent: 100 });
assert.deepEqual(synced.games, base.games);
assert.deepEqual(synced.gameGuides, base.gameGuides);
assert.deepEqual(synced.preferences.progressNotes, base.preferences.progressNotes);
assert.deepEqual(synced.preferences.gamePlatforms, base.preferences.gamePlatforms);
assert.deepEqual(synced.preferences.saveRecords, base.preferences.saveRecords);
const restored = applyOperations(synced, [
  { type: "game-status", id, value: "finished" }, { type: "gaming", value: false }, { type: "gaming", value: true }
]);
assert.deepEqual(progress(restored), progress(synced));
const cleared = applyOperations(restored, [op({ percent: null, minutes: null })]);
assert.equal(progress(cleared)[id], undefined);
assert.deepEqual(progress(cleared)[guide], progress(base)[guide]);
const remote = applyOperations(base, [op({ minutes: 12 }, "igdb-1212")]);
assert.deepEqual(progress(remote)["igdb-1212"], { minutes: 12 });
console.log("PASS validation, retry, independent fields, guide separation and status retention");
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
        for (const op of payload.operations) if (!["refresh","game-progress","guide-progress"].includes(op.type)) errors.push(op.type);
      }
      return r.fallback();
    });
    const press = (scope, name) => scope.getByRole("button", { name, exact: true }).first().click();
    const dialog = p.locator("dialog[open]").last();
    const panel = dialog.locator(".game-progress");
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
      await p.goto(origin);
      await press(p.locator("nav:visible"), "Library");
      await press(p, "Update Split Fiction");
      await panel.waitFor();
    };
    const send = async (scope, name, type = "game-progress") => {
      const sent = p.waitForResponse(r => r.url() === origin + "/api/library" && r.request().method() === "POST" &&
        r.request().postDataJSON().operations.some(op => op.type === type));
      await press(scope, name);
      assert((await sent).ok());
    };
    const field = name => panel.getByLabel(name, {exact:true});
    await visit();
    await press(panel, "Add progress");
    await fit();
    await field("Hours").fill("10");
    await field("Minutes").fill("65");
    await press(panel, "Save progress");
    await panel.getByRole("alert").waitFor();
    await field("Minutes").fill("45");
    await press(panel, "+30 min");
    assert.equal(await field("Hours").inputValue(), "11");
    assert.equal(await field("Minutes").inputValue(), "15");
    await field("Completion percentage").fill("101");
    await press(panel, "Save progress");
    assert.match(await panel.getByRole("alert").innerText(), /percentage/);
    await field("Completion percentage").fill("45");
    await panel.getByRole("combobox",{ name: "Platform" }).selectOption("PC");
    await send(panel, "Save progress");
    assert.deepEqual(progress(f.document)[id], { minutes: 675, percent: 45, platform: "PC" });
    await visit();
    await panel.getByText("11h 15m").waitFor();
    await fit();
    await press(panel, "Edit progress");
    await press(panel, "+1 hour");
    await press(panel, "Cancel");
    await panel.getByText("11h 15m").waitFor();
    await press(dialog, "Game details for Split Fiction");
    await panel.getByText("45%").waitFor();
    await press(panel, "Edit progress");
    await field("Adjust completion").press("End");
    await send(panel, "Save progress");
    assert.equal(progress(f.document)[id].percent, 100);
    assert.equal(f.document.games[id], "playing");
    await press(panel, "Edit progress");
    await field("Minutes").fill("57");
    await press(panel, "Clear progress");
    await press(panel, "Keep progress");
    assert.equal(await field("Minutes").inputValue(), "57");
    await press(panel, "Clear progress");
    await send(panel, "Confirm clear");
    assert(!progress(f.document)[id]);
    await press(dialog, "Close dialog");
    await press(dialog, "Close");
    await press(p, "Update Grand Theft Auto VI");
    await fit();
    await panel.locator(".gp-awards").getByText("2 / 55").waitFor();
    await panel.locator(".gp-awards").click();
    await dialog.getByRole("heading", {name: "Xbox achievements"}).waitFor();
    await dialog.locator("#gg-x2 .gg-line").click();
    await send(dialog.locator("#gg-x2"), "Undo", "guide-progress");
    await press(dialog, "Close game guide");
    await panel.locator(".gp-awards").getByText("1 / 55").waitFor();
    assert.equal(f.document.gameGuides[guide].t1, 1);
    assert.deepEqual(progress(f.document)[guide], progress(base)[guide]);
    assert.deepEqual(f.document.games, base.games);
    assert.deepEqual(f.document.preferences.progressNotes, base.preferences.progressNotes);
    assert.deepEqual(errors, []);
    console.log("PASS", engine.name(), "four widths, validation, save, edit, reload, cancel, clear and Xbox guide updates");
  } finally { await browser.close(); }
}
(async () => {
  await run(chromium);
  if (process.env.SCENE_TEST_WEBKIT) await run(webkit);
})().catch(e => { console.error(e); process.exitCode = 1; });
