// Run like mobile-flows.cjs with SCENE_QA_ORIGIN pointing to the local build.
// Auth, streaming data, episode metadata and every library write use isolated fixtures.
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require(process.env.SCENE_PLAYWRIGHT_PATH || "playwright");
const { fixture, origin, noOverflow } = require("./mobile-flows.cjs");
const lib = name => require(path.resolve(process.argv[2], "lib", name + ".js"));
const { applyOperations, emptyLibrary, projectLibrary } = lib("library-state");
const { parseSearchIntent } = lib("search-intent");
const { localDay } = lib("scene-shelf");
const { addDays } = lib("episode-calendar");
const today = localDay(new Date());
const tomorrow = addDays(today, 1);
const offer = { type: "sub", key: "netflix", name: "Netflix", url: "https://example.invalid" };
const title = (id, name, fields) => ({
  id: "tmdb-tv-" + id, tmdbId: id, name, kind: "series", year: 2020,
  genres: ["Drama"], summary: "", poster: origin + "/posters/tv-54198.jpg",
  availabilityRegion: "GB", offers: [offer], checked: new Date().toISOString(), ...fields,
});
const bear = title(1, "The Bear");
const future = title(2, "Coming soon");
const unknown = title(3, "Incomplete season");
const gap = title(4, "Earlier gap");
const manga = { id: "kitsu-38", slug: "one-piece", name: "One Piece", poster: null,
  summary: "", chapters: 25, volumes: 3, publication: "current" };
const movies = Array.from({length: 6}, (_, i) => title(10 + i, "Film " + i, {
  id: 'tmdb-movie-' + (10 + i), kind: "movie", genres: ["Mystery"], poster: origin + "/posters/film-dune-2020.jpg",
}));
const prefs = [
  {type: "onboard", value: true}, {type: "theme", value: "daylight"},
  {type: "service", key: "netflix", value: true}, {type: "gaming", value: true},
];
const ops = [
  ...prefs,
  ...[bear, future, unknown, gap].map(t => ({
    type: "episode", title: t, season: 1, episodes: t === gap ? [2] : [1,2], value: true,
  })),
  {type: "title", title: movies[0], fields: {saved: true}},
  {type: "title", title: movies[1], fields: {hidden: true}},
  {type: "title", title: movies[2], fields: {watched: true}},
  {type: "plan", key: "screen:tmdb-movie-10", date: addDays(today, 3)},
  {type: "game-status", id: "astro-bot", value: "playing"},
  {type: "manga-progress", manga, fields: {status:"reading", chapters: 12.5, volumes: 1}},
];
const errors = [];
async function setup(browser, fields, releases = []) {
  const f = await fixture(browser, true);
  const p = f.page;
  p.on("pageerror", e => errors.push(e.message));
  await p.emulateMedia({ reducedMotion: "reduce" });
  f.document = applyOperations(emptyLibrary(), fields);
  await p.route("**/api/**", route => {
    const url = new URL(route.request().url()), routePath = url.pathname;
    const send = json => route.fulfill({json});
    if (routePath.endsWith("/calendar")) return send({partial:false, episodes:routePath.includes("tv-1/") ? releases : []});
    if (routePath.endsWith("/episodes")) {
      const airDate = routePath.includes("tv-2/") ? addDays(today, 6) : "2020-04-01";
      return send({seasons:[{number:1, name:"Season 1", episodeCount:4, airDate}], season:1,
        episodes:(routePath.includes("tv-3/") ? [1,2,4] : [1,2,3,4]).map(number => (
          {number, name:"Spoiler " + number, airDate, runtime:30}
        ))});
    }
    if (routePath === "/api/manga") return send({chapters:[]});
    if (routePath === "/api/reminders") return send({reminders:[],endpoints:[],publicKey:null});
    if (routePath === "/api/availability-alerts") return send({enabled:false,automatic:false,events:[]});
    if (routePath === "/api/people/following") return send({people:[],updates:[],failedPeople:[],hasMore:false});
    if (routePath === "/api/discover") return send({genres:["Mystery"],titles:[
      ...movies, bear,
      title(30, "Wrong country", {availabilityRegion:"US"}),
      title(31, "Unconfirmed", {offers:[]}),
      title(32, "Other service", {offers:[{...offer,key:"prime"}]}),
      title(33, "Rental", {offers:[{...offer,type:"rent"}]}),
    ]});
    if (routePath === "/api/search" && url.searchParams.has("stream")) {
      const intent = parseSearchIntent(url.searchParams.get("q"));
      const result = {titles:[movies[0]], page:1, hasMore:false, interpretation:intent?.label};
      return route.fulfill({contentType:"application/x-ndjson",body:JSON.stringify({type:"complete",result})+"\n"});
    }
    return route.fallback();
  });
  await p.goto(origin);
  const consent = p.getByRole("button", {name:"Essential only"});
  await p.locator(".mobile-nav button").first().waitFor();
  if (await consent.isVisible()) await consent.click();
  return f;
}
async function nav(p, name) {
  await p.locator("nav:visible").getByRole("button",{name,exact:true}).first().click();
}
async function synced(fn) {
  for (let i=0; i<60; i++) {
    if (fn()) return;
    await new Promise(r => setTimeout(r, 80));
  }
  assert.ok(fn(), "Expected library change did not sync to fixture");
}
async function resize(p, width) {
  await p.setViewportSize({width, height: 844});
  await noOverflow(p);
}
(async () => {
  const browser = await chromium.launch({executablePath: process.env.SCENE_CHROMIUM || "/usr/bin/chromium",
    args:["--no-sandbox","--disable-gpu","--no-proxy-server"]});
  try {
    const f = await setup(browser, ops);
    const p = f.page;
    const button = name => p.getByRole("button",{name,exact:true});
    const state = () => projectLibrary(f.document);
    const watched = () => state().tracking.find(t => t.title.tmdbId === 1).progress.episodes[1];
    const undo = () => p.locator(".toast.visible button").click();
    await nav(p, "Library");
    const log = button("Mark The Bear, season 1, episode 3 watched");
    await log.waitFor();
    await button("Mark Earlier gap, season 1, episode 1 watched").waitFor();
    await p.getByText("Coming up · S1 E3").waitFor();
    assert.equal(await p.locator(".progress-entry .row-action[aria-label^=Mark]").count(),2);
    assert.doesNotMatch(await p.locator(".library-panel").innerText(),/Spoiler/);
    await p.getByText("12.5 of 25 chapters").waitFor();
    await log.click();
    await button("Mark The Bear, season 1, episode 4 watched").waitFor();
    await synced(() => watched()[3] && !watched()[4]);
    await undo();
    await log.waitFor();
    await synced(() => !watched()[3] && watched()[2]);
    await button("Update One Piece").click();
    await p.getByLabel("Chapters read").fill("13");
    await button("Update progress").click();
    await p.getByText("13 of 25 chapters").waitFor();
    await button("Update ASTRO BOT").click();
    await p.locator("dialog[open]").getByText("Finished",{exact:true}).click();
    await synced(() => state().games["astro-bot"] === "finished");
    await button("Finished").click();
    await p.getByText("ASTRO BOT",{exact:true}).waitFor();
    await button("In progress").click();
    for (const width of [320,390,768,1024,1340]) await resize(p,width);
    await p.locator(".saved-preview button").first().click();
    assert.equal(await button("Saved").getAttribute("aria-pressed"),"true");
    console.log("PASS Library: progress, missed episodes, future and incomplete data, Undo, manga, gaming and desktop saved list.");

    await nav(p,"Search");
    await p.locator(".pick-grid button").first().waitFor();
    assert.equal(await p.locator(".pick-grid button:visible").count(),5);
    assert.equal(await p.locator(".search-explore .scene-browse:visible").count(),0);
    for (const width of [1024,801,768,320,390]) await resize(p,width);
    assert.equal(await p.locator(".pick-grid button:visible").count(),3);
    await button("See all service picks").click();
    const listed = await p.locator(".pick-grid").innerText();
    assert.doesNotMatch(listed,/Rental|Other service|Unconfirmed|Wrong country|Film 1|Film 2/);
    assert.match(listed,/The Bear/);
    await button("Filters and services").click();
    await p.locator("dialog#catalogue-filters[open]").waitFor();
    await p.keyboard.press("Escape");
    await button("See all moods").click();
    assert.equal(await p.locator(".mood-grid button").count(),8);
    await button("Whodunnits").click();
    await p.getByText(/Searching for Mystery films/).waitFor();
    await button("Clear search").click();
    await p.locator("#search").focus();
    await p.locator("#search-suggestions").getByText("mystery films",{exact:true}).waitFor();
    await p.locator("#search").fill("Resident Evil");
    await p.locator("#search").press("Escape");
    await p.getByRole("group",{name:"Title type"}).getByText("Games",{exact:true}).click();
    await p.locator("#search").fill("");
    await p.locator("#search").press("Escape");
    await p.locator(".mood-grid").waitFor();
    console.log("PASS Search: responsive navigation, service, region and feedback filtering, mood search, recent queries and format tabs.");

    await nav(p,"Calendar");
    await p.getByText("Tonight is open").waitFor();
    await p.locator(".scene-week button").nth(1).click();
    await p.getByText("Plan your day").waitFor();
    await p.getByRole("button",{name:/Add The Bear to/}).click();
    const key = "screen:tmdb-series-1";
    await synced(() => state().plans[key] === tomorrow);
    assert.equal(state().plans["screen:tmdb-movie-10"],addDays(today,3));
    await undo();
    await synced(() => !state().plans[key]);
    await button("Find a title").click();
    await p.getByLabel("Search your library").fill("Film 0");
    await p.getByText(/Move from/).waitFor();
    await p.locator("dialog[open]").getByRole("button",{name:"Close"}).click();
    for (const width of [320,390,768,1024,1340]) await resize(p,width);
    await f.context.close();

    const r = await setup(browser, ops, [{season:1,number:3,airDate:today}]);
    await nav(r.page, "Calendar");
    await r.page.getByRole("heading", {name:"This week’s releases"}).waitFor();
    await r.page.locator('.release-diary [data-today=true]').waitFor();
    assert.equal(await r.page.locator(".calendar-ideas").count(),0);
    await r.context.close();
    const blank = await setup(browser, [...prefs,{type:"gaming",value:false},{type:"theme",value:"midnight"}]);
    await nav(blank.page,"Calendar");
    assert.equal(await blank.page.locator(".calendar-suggestion").count(),0);
    await blank.page.getByText("Find a title").click();
    await blank.page.locator(".mood-grid").waitFor();
    assert.equal(await blank.page.locator(".search-explore").getByText("Games",{exact:true}).count(),0);
    await noOverflow(blank.page);
    assert.deepEqual(errors,[]);
    await blank.context.close();
    console.log("PASS Calendar: selected-day add, Undo, existing plans, picker, releases, empty library and gaming disabled.");
  } finally {
    await browser.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
