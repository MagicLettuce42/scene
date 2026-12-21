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
const { matchPool, matchPair, winnerChanges, winnerPlan } = lib("scene-match");
const { calendarPlans } = lib("episode-plans");
const { libraryItems, localDay } = lib("scene-shelf");
const { addDays } = lib("episode-calendar");
const { titles } = lib("catalogue");
const member = "00000000-0000-4000-8000-000000000001";
const items = ["Interstellar", "The Wild Robot", "Dune", "Knives Out", "Severance"].map((name, i) => ({
  title: titles.find(t => t.name === name), key: "film-" + i, votes: 9 - i, voted: false, addedBy: member,
}));
const film = items[0].title, day = localDay(new Date());
const base = applyOperations(emptyLibrary(), [
  { type: "onboard", value: true }, { type: "auto-availability", value: false },
  { type: "theme", value: "electric-yellow" },
  { type: "title", title: items[1].title, fields: { saved: true } },
  { type: "plan", key: winnerPlan(emptyLibrary(), items[1].title).key, date: day },
]);
assert.equal(matchPool([...items, { ...items[0], key:"alias" }]).length, 5);
const draw = items.slice(0, 4);
assert.deepEqual(matchPair(draw, []), [items[0], items[3]]);
assert.deepEqual(matchPair(draw, [items[0]]), [items[1], items[2]]);
assert.deepEqual(matchPair(draw, [items[0], items[2]]), [items[0], items[2]]);
assert.deepEqual(matchPair(draw, [items[0], items[2], items[2]]), []);
assert.deepEqual(matchPair(draw.slice(1), []), []);
const tomorrow = addDays(day, 1);
for (const date of [day, addDays(day, -1), addDays(day, 7)]) assert.throws(() => winnerChanges(base, film, date));
assert.throws(() => winnerChanges(base, items[1].title, tomorrow));
const series = items[4].title;
const tracking = applyOperations(base, [
  { type: "episode", title: series, season: 1, episodes: [2], value: true },
  { type: "title", title: film, fields: { hidden: true } },
]);
assert.throws(() => winnerChanges(tracking, film, tomorrow));
assert.equal(winnerChanges(tracking, series, tomorrow).length, 1);
const episode = winnerPlan(tracking, series).key + ":s1:e3";
const already = applyOperations(tracking, [{ type: "plan", key: episode, date: tomorrow }]);
assert.throws(() => winnerChanges(already, series, addDays(day, 2)));
const changes = winnerChanges(base, film, tomorrow);
const batch = { revision: 1, operations: changes, id: "schedule-winner-1" };
assert(validateMutation(batch));
const result = applyMutation(base, batch);
assert.equal(applyMutation(result, batch), result);
const shelf = projectLibrary(result);
assert.equal(calendarPlans(libraryItems(shelf), shelf.plans).length, 2);
assert.deepEqual(shelf.history, []);
console.log("PASS distinct shortlist, knockout rounds, occupied dates, existing plans, episodes and calendar visibility.");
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
    p.setDefaultTimeout(7000);
    const list = { id: "10000000-0000-4000-8000-000000000002", ownerId: member, archived:false,
      members:2, name:"Friday films", count:items.length };
    const people = [{ id:member, name:"You" },{ id:"other", name:"Jamie" }];
    const writes = [];
    let shortlist = items, reads = 0;
    await p.route("**/api/shared*", r => {
      if (r.request().method() !== "GET") errors.push("Shared vote or list changed");
      const detail = new URL(r.request().url()).searchParams.has("id");
      if (detail) reads++;
      return r.fulfill({ json: detail ? { ...list, people, items:shortlist, invites:[] } : { lists:[list] } });
    });
    await p.route("**/api/movie-night*", r => {
      if (r.request().method() !== "GET") errors.push("Movie Night changed");
      return r.fulfill({ json:{ ready:false, people:[], commonServices:[] } });
    });
    await p.route("**/api/library", r => {
      if (r.request().method() === "POST") {
        const payload = r.request().postDataJSON();
        if (!validateMutation(payload)) errors.push("Invalid library write");
        if (payload.operations.some(op => op.type !== "refresh")) writes.push(payload.operations);
      }
      return r.fallback();
    });
    const press = name => p.getByRole("button", {name,exact:true}).first().click();
    const stage = p.locator(".sm-stage");
    const wait = name => stage.getByText(name, {exact:true}).first().waitFor();
    const snap = async name => {
      await noOverflow(p);
      assert(await stage.evaluate(e => e.scrollWidth <= e.clientWidth + 1));
      if (process.env.SCENE_MATCH_SHOTS) {
        await p.waitForTimeout(460);
        await stage.screenshot({ path:"../captures/" + engine.name() + "-match-" + name + ".png" });
      }
    };
    await p.goto(origin);
    await p.locator("nav:visible").getByRole("button",{name:"Library",exact:true}).first().click();
    await press("Film & TV watchlist");
    await p.locator(".watchlist-primary-tabs").getByText("Shared",{exact:true}).click();
    await press("Open list");
    await p.locator(".movie-night-steps button").nth(2).click();
    await press("Start match");
    await wait("Choose your four");
    const options = stage.locator(".sm-options button");
    assert.equal(await options.count(), 5);
    assert(await options.nth(4).isDisabled());
    await options.nth(3).click(); await options.nth(4).click();
    await press("Start semi-finals");
    await wait("Semi-final 1");
    assert(await stage.getByText("Severance").count());
    for (const width of [390,320,768,1440,390]) {
      await p.setViewportSize({width,height:844});
      await snap(String(width));
    }
    await p.emulateMedia({ reducedMotion:"reduce" });
    const pick = title => stage.getByRole("button",{name: new RegExp("^Pick " + title)}).click();
    const first = stage.getByRole("button",{name:/^Pick Interstellar/});
    await first.focus(); await p.keyboard.press("Enter");
    await wait("Semi-final 2");
    await stage.locator("h4:focus").waitFor();
    await press("Undo pick");
    await pick("Interstellar"); await pick("Dune");
    await wait("Final");
    assert.equal(await stage.locator(".sm-art").first().evaluate(el => getComputedStyle(el).animationName), "none");
    await pick("Dune"); await wait("Winner");
    await press("Undo pick"); await pick("Interstellar");
    await press("Plan an evening");
    await snap("winner");
    const days = stage.locator(".sm-days button");
    assert(await days.first().isDisabled());
    await days.nth(1).click();
    assert.equal(writes.length, 0);
    // A concurrent personal booking must survive the explicit Save & plan.
    f.document = applyOperations(base, [
      { type:"title", title:items[2].title, fields:{saved:true} },
      { type:"plan", key:winnerPlan(base,items[2].title).key, date:tomorrow },
    ]);
    await press("Save & plan");
    await stage.getByText(/Your library changed/).waitFor();
    assert(await days.nth(1).isDisabled());
    assert(!projectLibrary(f.document).saved.some(t => t.id === film.id));
    await days.nth(2).click();
    f.failLibrary = true;
    await press("Save & plan"); await stage.getByText("Fixture offline").waitFor();
    f.failLibrary = false;
    await press("Save & plan"); await stage.getByText(/On your calendar/).waitFor();
    assert.equal(writes.length, 3);
    assert(writes.every(ops => ops.length === 2 && ops[0].type === "title" && ops[1].type === "plan"));
    const saved = projectLibrary(f.document);
    assert.equal(saved.plans[winnerPlan(base,film).key], addDays(day,2));
    assert.equal(calendarPlans(libraryItems(saved), saved.plans).length, 3);
    await press("Rematch");
    await wait("Semi-final 1");
    const before = reads;
    shortlist = [...items].reverse().map(i => ({...i, votes: 10 - i.votes}));
    await press("Refresh shared lists");
    for (let n = 0; n < 80 && reads === before; n++) await p.waitForTimeout(50);
    assert(reads > before); await wait("Semi-final 1");
    shortlist = items.slice(1, 4);
    await press("Refresh shared lists");
    await wait("The shortlist changed");
    await press("Back to voting");
    await p.locator(".sm-launch").getByText("Find films").waitFor();
    assert(await p.getByRole("button",{name:"Pick a winner"}).isVisible());
    assert.equal(writes.length, 3);
    assert.deepEqual(errors, []);
    console.log("PASS",engine.name(),"shortlist, keyboard, undo, rematch, four widths, reduced motion, booking conflict, retry, refresh and private picks");
  } finally { await browser.close(); }
}
(async () => {
  await run(chromium);
  if (process.env.SCENE_TEST_WEBKIT) await run(webkit);
})().catch(e => { console.error(e); process.exitCode=1; });
