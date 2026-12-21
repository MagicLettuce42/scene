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
const { titles } = lib("catalogue");
const { readExport, matchExport, importChanges, reviewImport, importConflict } = lib("library-import");
const film = titles.find(t => t.name === "Interstellar");
const dune = titles.find(t => t.name === "Dune");
const original = { ...dune, id: "film-1984", year: 1984, poster: null };
const show = titles.find(t => t.name === "Severance");
const watched = '\ufeffDate,Name,Year,Letterboxd URI,Review\r\n' +
  '2025-01-01,Interstellar,2014,one,"private, data\nwith ""quotes"""\r\n' +
  '2025-01-03,Dune,,two,private\r\n2025-01-04,Dune,,two,\r\n';
const imdb = 'Position,Const,Title,Title Type,Year,Your Rating,Date Rated\n' +
  '1,tt11280740,Severance,TV Series,2022,8,2024-05-05\n2,tt9876543,Episode,TV Episode,2024,,';
const list = readExport("watched.csv", watched);
assert.equal(list.duplicates, 1);
assert.equal(list.destination, "watched");
assert.equal(list.rows.length, 2);
assert(!JSON.stringify(list).includes("private"));
assert.equal(readExport("watchlist.csv", watched).destination, "saved");
assert.equal(readExport("diary.csv", watched).destination, "watched");
assert.equal(readExport("watchlist.csv", imdb).skipped, 1);
assert.equal(readExport("watchlist.csv", imdb).destination, "saved");
const rated = readExport("ratings.csv", 'Const,Title,Year,Title Type,Your Rating,Date Rated\ntt11280740,Severance,2022,TV Mini Series,8,2024-05-05');
assert.equal(rated.destination, "watched");
assert.equal(rated.rows[0].kind, "series");
assert.equal(readExport("watched.csv", 'Name,Year,Letterboxd URI\n"Love, ""Again""",1999,one').rows[0].name, 'Love, "Again"');
for (const bad of ['a,b,c\none,two,three', watched + '"oops', watched + '\0', ""]) assert.throws(() => readExport("a.csv", bad));
assert.throws(() => readExport("export.zip", watched));
assert.equal(matchExport(list.rows[1], [dune, original], []).choice, undefined);
assert.equal(matchExport({ ...list.rows[1], year: 1984 }, [dune, original], []).choice, original);
assert.equal(matchExport({ ...rated.rows[0], name: "Local title" }, [show], []).choice, show);
assert.equal(matchExport(rated.rows[0], [{ ...show, imdbId: "tt8765432" }], []).choice, undefined);
const picked = matchExport(list.rows[0], [film], []);
assert.equal(reviewImport([picked, picked], [], "saved").selected.length, 1);
assert.equal(reviewImport([picked], [{ title: film, note: "Newer" }], "saved").selected.length, 0);
assert(importConflict({ title: film, saved: false }, "saved"));
assert.throws(() => importChanges([film, film], [], "saved"));
assert.throws(() => importChanges([film], [{ title: film, hidden: true }], "watched"));
const base = applyOperations(emptyLibrary(), [
  { type: "onboard", value: true }, { type: "auto-availability", value: false },
  { type: "theme", value: "electric-yellow" },
  { type: "review", title: show, fields: { note: "Keep this", rating: 4 } },
  { type: "episode", title: show, season: 1, episodes: [1], value: true },
]);
const changes = importChanges([film], [], "watched");
const batch = { id: "test-import-batch", operations: changes, at: Date.now(), day: lib("scene-shelf").localDay(new Date()) };
const result = applyMutation(base, batch);
assert.equal(applyMutation(result, batch), result);
assert.deepEqual(projectLibrary(result).history, []);
assert.throws(() => importChanges([film], Object.values(result.entries), "watched"));
console.log("PASS CSV quoting, file types, rating columns, ID conflicts, duplicate and hidden titles, repeated imports and activity.");
// Exercise the member route with a local catalogue response and no live requests.
async function checkLookup() {
  const auth = lib("auth/server");
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Compiled GET handler
  const { GET } = require(path.resolve(process.argv[2], "app/api/search/route.js"));
  const originalAuth = auth.requireSceneMember, fetcher = globalThis.fetch, key = process.env.TMDB_API_KEY;
  try {
    process.env.TMDB_API_KEY = "sample";
    const query = id => GET(new Request("https://scene.example.invalid/api/search?suggest=1&import=1&region=US&kind=series&q=S&imdb=" + id));
    let requests = 0;
    globalThis.fetch = async url => {
      requests++;
      const test = new URL(url);
      if (test.pathname !== "/3/find/tt11280740" || test.searchParams.get("external_source") !== "imdb_id")
        throw Error("Unexpected catalogue request.");
      return Response.json({ tv_results: [{id: 421, name: "Severance", first_air_date: "2022-01-01", genre_ids:[18]}] });
    };
    auth.requireSceneMember = async () => ({error: new Response(null, {status:401})});
    assert.equal((await query(show.imdbId)).status, 401);
    auth.requireSceneMember = async () => ({error:null});
    assert.equal((await query("invalid")).status, 400);
    assert.equal(requests, 0);
    const r = await query(show.imdbId);
    assert.equal(r.status, 200);
    assert.match(r.headers.get("cache-control"), /no-store/);
    const result = (await r.json()).titles[0];
    assert.deepEqual([result.kind, result.year, result.imdbId, result.availabilityRegion],
      ["series", 2022, show.imdbId, "US"]);
    assert.equal(requests, 1);
    console.log("PASS member-only import search, IMDb lookup, one-letter titles, region and invalid IDs.");
  } finally {
    if (key === undefined) delete process.env.TMDB_API_KEY;
    else process.env.TMDB_API_KEY = key;
    auth.requireSceneMember = originalAuth;
    globalThis.fetch = fetcher;
  }
}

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
    p.setDefaultTimeout(8500);
    let searches = 0, submissions = 0;
    await p.route("**/api/search?*", r => {
      const params = new URL(r.request().url()).searchParams;
      if (params.get("import") !== "1") return r.fallback();
      searches++;
      if (r.request().url().includes("private")) errors.push("Private field leaked");
      if (params.get("q") === show.name && params.get("imdb") !== show.imdbId) errors.push("Missing IMDb ID");
      return r.fulfill({json:{ titles: params.get("q") === dune.name ? [dune,original] :
        params.get("q") === show.name ? [show] : [film] }});
    });
    await p.route("**/api/library", r => {
      if (r.request().method() === "POST") {
        const data = r.request().postDataJSON();
        if (!validateMutation(data)) errors.push("Invalid write");
        if (data.operations.some(op => op.import)) {
          submissions++;
          if (data.operations.some(op => !op.import || op.type !== "title") ||
            JSON.stringify(data).includes("private")) errors.push("Unexpected import payload");
        }
      }
      return r.fallback();
    });
    await p.goto(origin);
    const panel = p.locator("#settings-import");
    const press = name => panel.getByRole("button",{ name, exact:true }).first().click();
    async function visit() {
      await p.locator(".header-actions .daylight-settings:visible,.header-actions .account-profile-link:visible").first().click();
      const back = p.locator(".account-back:visible");
      await p.locator(".account-menu").waitFor();
      if (await back.count()) await back.click();
      await p.locator("#settings-import-link").click();
      await panel.locator(".imp-hero").waitFor();
    }
    const upload = (name, data) => panel.locator('input[type=file]').setInputFiles({
      name, mimeType: "text/csv", buffer: Buffer.from(data),
    });
    await visit();
    await upload("bad.csv", "bad csv");
    await panel.getByRole("alert").waitFor();
    await upload("watched.csv", watched);
    await panel.getByText(/Skipped 1 duplicate/).waitFor();
    assert.equal(searches, 0);
    await press("Find matches");
    await panel.getByText("Choose match").click();
    await panel.locator(".imp-candidate").filter({hasText:"2021"}).click();
    assert.equal(await panel.locator("input:checked").count(), 2);
    assert.equal(submissions, 0);
    for (const width of [320, 390, 768, 1440]) {
      await p.setViewportSize({width, height:844});
      await noOverflow(p);
      assert(await panel.locator(".imp").evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      if (process.env.SCENE_IMPORT_SHOTS && (width === 390 || width === 1440))
        await p.screenshot({ path:"../captures/" + engine.name() + "-import-" + width + ".png" });
    }
    // Another session added one of the proposed titles after the review.
    f.document = applyOperations(base, [{type:"title", title:film, fields:{watched:true}}]);
    await press("Import 2 titles");
    await panel.getByText(/Your library changed/).waitFor();
    await panel.getByText("Already watched",{exact:true}).waitFor();
    assert.equal(submissions, 1);
    await press("Import 1 title");
    await panel.getByText("1 title imported").waitFor();
    assert.equal(projectLibrary(f.document).feedback.filter(x => x.watched).length, 2);
    assert.deepEqual(projectLibrary(f.document).history, []);
    await press("Import another file");
    await upload("watchlist.csv", imdb);
    await press("Find matches");
    await panel.getByText(/In Scene · keep notes/).waitFor();
    const checkbox = panel.getByRole("checkbox",{name:"Include Severance"});
    assert(!await checkbox.isChecked());
    await checkbox.click();
    await press("Import 1 title");
    await panel.getByText("1 title imported").waitFor();
    assert.equal(projectLibrary(f.document).saved.length, 1);
    assert.deepEqual(projectLibrary(f.document).progressEntries, projectLibrary(base).progressEntries);
    assert.deepEqual(projectLibrary(f.document).reviews, projectLibrary(base).reviews);
    assert.deepEqual(projectLibrary(f.document).saveRecords, {});
    await p.reload();
    await visit();
    await upload("watchlist.csv", imdb);
    await press("Find matches");
    await panel.getByText("Already saved",{exact:true}).waitFor();
    assert(await panel.getByRole("button",{name:"Import 0 titles"}).isDisabled());
    assert.equal(submissions, 3);
    assert.deepEqual(errors, []);
    console.log("PASS", engine.name(), "four widths, remakes, revision conflict, existing progress, repeat after reload and write isolation.");
  } finally { await browser.close(); }
}
(async () => {
  await checkLookup();
  await run(chromium);
  if (process.env.SCENE_TEST_WEBKIT) await run(webkit);
})().catch(e => { console.error(e); process.exitCode = 1; });
