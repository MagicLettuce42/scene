// Run against the compiled library and local worker as in guides-and-plans.cjs.
// Provider, account, friends and catalogue responses are all isolated fixtures.
const assert = require("node:assert/strict"),
  path = require("node:path");
const { chromium } = require(process.env.SCENE_PLAYWRIGHT_PATH || "playwright");
const { fixture, origin, noOverflow } = require("./mobile-flows.cjs");
const lib = (name) => require(path.resolve(process.argv[2], "lib", name + ".js"));
const { applyOperations, emptyLibrary, projectLibrary, validateMutation } = lib("library-state");
const { parseAmount, nextRenewal, subscriptionSummary } = lib("subscriptions");
const { discoveryQuery, gameSuggestions, mangaSuggestions } = lib("discovery-queries");
const { parseSearchIntent } = lib("search-intent");
const { games } = lib("gaming");
const { runWithRegion } = lib("region-server");
const { smartSearch } = lib("smart-search");
const { services } = lib("catalogue");
const valid = (op) => validateMutation({ id: "service-cost-test-111", revision: 0, operations: [op] });
const monthly = {
  type: "service-cost",
  region: "GB",
  key: "netflix",
  value: { amount: 990, cycle: "month", renewal: "2024-01-31" },
};
const annual = {
  type: "service-cost",
  region: "GB",
  key: "disney",
  value: { amount: 9900, cycle: "year", renewal: "2024-02-29" },
};
const offer = { key: "netflix", name: "Netflix", type: "sub", url: "https://example.invalid" };
const disney = { ...offer, key: "disney", name: "Disney+" };
const tv = (id, name, poster, runtime, offers) => ({
  id: "tmdb-tv-" + id,
  tmdbId: id,
  name,
  kind: "series",
  poster: origin + "/posters/" + poster + ".jpg",
  year: 2023,
  genres: ["Drama"],
  runtime,
  summary: "",
  availabilityRegion: "GB",
  offers,
  checked: new Date().toISOString(),
});
const saved = [
  tv(1, "Severance", "tv-44933", 55, [offer, disney]),
  tv(2, "The Bear", "tv-54198", 32, [offer]),
  tv(3, "Unavailable", "tv-49041", 25, [{ ...offer, type: "rent" }]),
  { ...tv(4, "Wrong region", "tv-49041", 23, [offer]), availabilityRegion: "US" },
  tv(5, "Hidden", "tv-45039", 23, [offer]),
  tv(6, "Watched", "tv-49041", 23, [offer]),
];
const common = saved.map((t) => "series:" + t.tmdbId);
const ops = [
  { type: "onboard", value: true },
  { type: "theme", value: "daylight" },
  { type: "gaming", value: true },
  ...["netflix", "disney"].map((key) => ({ type: "service", key, value: true })),
  ...saved.map((title) => ({
    type: "title",
    title,
    fields: { saved: true, hidden: title.name === "Hidden", watched: title.name === "Watched" },
  })),
  monthly,
  annual,
];
const document = applyOperations(emptyLibrary(), ops);
assert.ok(valid(monthly) && valid(annual));
for (const change of [
  { key: "__proto__" },
  { region: "XX" },
  { key: "hulu" },
  { value: { amount: -2, cycle: "month" } },
  { value: { amount: 2.1, cycle: "month" } },
  { value: { amount: 50, cycle: "week" } },
  { value: { amount: 90, cycle: "year", renewal: "2025-02-29" } },
])
  assert.equal(valid({ ...monthly, ...change }), null);
assert.equal(nextRenewal(monthly.value, "2024-02-10"), "2024-02-29");
assert.equal(nextRenewal(monthly.value, "2024-03-01"), "2024-03-31");
assert.equal(nextRenewal(annual.value, "2025-02-28"), "2025-02-28");
assert.equal(nextRenewal(annual.value, "2025-03-01"), "2026-02-28");
assert.equal(parseAmount("0.29"), 29);
assert.equal(parseAmount("7.3"), 730);
assert.equal(parseAmount("0"), 0);
for (const text of ["", "1e2", "-1", "2.334", "10000"]) assert.equal(parseAmount(text), null);
const s = subscriptionSummary(
  "GB",
  ["netflix", "disney"],
  projectLibrary(document).serviceCosts,
  saved.slice(0, 4),
  "2025-03-01",
);
assert.deepEqual([s.covered, s.overlap, s.monthly, s.annual], [2, 1, 1815, 21780]);
const us = applyOperations(document, [{ type: "region", value: "US" }]);
assert.deepEqual(projectLibrary(us).serviceCosts, {});
const back = applyOperations(us, [
  { ...monthly, region: "US", value: { amount: 589, cycle: "month" } },
  { type: "region", value: "GB" },
]);
assert.equal(projectLibrary(back).serviceCosts.netflix.amount, 990);
assert.equal(
  projectLibrary(applyOperations(back, [{ ...monthly, value: null }])).serviceCosts.netflix,
  undefined,
);
assert.deepEqual(projectLibrary(emptyLibrary()).serviceCosts, {});
for (const service of services)
  assert.equal(
    parseSearchIntent("a film under 90 minutes on " + service.name)?.service,
    service.key,
    service.name,
  );
assert.equal(parseSearchIntent("films on NOW TV")?.service, "now");
assert.equal(discoveryQuery("The Game"), null);
assert.equal(discoveryQuery("Like a Dragon"), null);
assert.equal(discoveryQuery("Something like Stranger Things").seed, "Stranger Things");
assert.equal(discoveryQuery("Films like Dune (2021)").year, 2021);
assert.ok(
  gameSuggestions(discoveryQuery("A cosy game for a Sunday afternoon"), games, ["ps5"]).items.every((g) =>
    g.platforms.includes("ps5"),
  ),
);
assert.ok(
  gameSuggestions(discoveryQuery("Co-op games on PS5"), games, ["switch"]).items.some(
    (g) => g.id === "it-takes-two",
  ),
);
assert.ok(!mangaSuggestions("Death Note").items.includes("Death Note"));
assert.equal(mangaSuggestions("Unknown"), null);
async function server() {
  const original = global.fetch;
  process.env.TMDB_API_KEY = "fixture";
  const calls = [];
  global.fetch = async (input) => {
    const url = new URL(input),
      p = url.pathname;
    calls.push(p);
    if (p.endsWith("/search/multi"))
      return Response.json({
        results: [{ media_type: "tv", name: "Stranger Things", id: 10, first_air_date: "2016-01-10" }],
      });
    if (p.endsWith("/tv/10/recommendations"))
      return Response.json({
        total_pages: 3,
        results: [10, 11, 12, 13, 14].map((id) => ({ id, name: "Related " + id, adult: id === 14 })),
      });
    if (p.endsWith("/watch/providers"))
      return Response.json({
        results: {
          GB: {
            [p.includes("/12/") ? "rent" : "flatrate"]: [
              { provider_id: 1, provider_name: p.includes("/13/") ? "Disney+" : "Netflix" },
            ],
          },
          US: { free: [{ provider_id: 1, provider_name: "Hulu" }] },
        },
      });
    if (p.endsWith("/genre/movie/list")) return Response.json({ genres: [] });
    if (p.endsWith("/watch/providers/movie"))
      return Response.json({ results: [{ provider_id: 1, provider_name: "Netflix" }] });
    if (p.endsWith("/discover/movie")) return Response.json({ results: [21, 22, 23].map((id) => ({ id })) });
    if (p.match(/movie\/2[123]$/))
      return Response.json({
        id: +p.slice(-2),
        title: "Film",
        runtime: [89, 90, null][+p.slice(-1) - 1],
        "watch/providers": { results: { GB: { flatrate: [{ provider_id: 1, provider_name: "Netflix" }] } } },
      });
    throw Error("Unexpected request " + p);
  };
  try {
    const params = new URLSearchParams("services=netflix&offer=all"),
      events = [];
    const result = await smartSearch("Something like Stranger Things", 1, params, {
      onTitle: (t) => events.push(t.tmdbId),
    });
    assert.deepEqual(events, [11]);
    assert.deepEqual(
      result.titles.map((t) => t.tmdbId),
      [11],
    );
    assert.ok(result.hasMore);
    assert.equal((await smartSearch("films like Stranger Things", 1, params)).emptyReason, "seed");
    const american = await runWithRegion("US", () =>
      smartSearch("Shows like Stranger Things", 1, new URLSearchParams("services=hulu&offer=all")),
    );
    assert.equal(american.titles.length, 3);
    assert.equal(american.titles[0].availabilityRegion, "US");
    assert.equal((await smartSearch("Films under 90 minutes", 1, params)).titles.length, 1);
    assert.equal((await smartSearch("Films up to 90 minutes", 1, params)).titles.length, 2);
    assert.ok(!calls.some((p) => p.endsWith("/14/watch/providers")));
    console.log(
      "PASS Service spend, renewals, private regional persistence, discovery grammar, streamed matches, availability and exact duration bounds.",
    );
  } finally {
    global.fetch = original;
  }
}
async function browserTest() {
  const browser = await chromium.launch({
    executablePath: process.env.SCENE_CHROMIUM || "/usr/bin/chromium",
    args: ["--no-sandbox", "--disable-gpu", "--no-proxy-server"],
  });
  const f = await fixture(browser, true),
    p = f.page;
  const b = (name) => p.getByRole("button", { name, exact: true });
  const nav = (name) => p.locator("nav:visible").getByRole("button", { name, exact: true }).first().click();
  const filterButton = p.getByRole("button", { name: /^Filters and services/ });
  const sheet = p.locator("dialog#catalogue-filters");
  const checkFilterButton = async (active) => {
    await filterButton.waitFor();
    assert.equal(await filterButton.count(), 1);
    assert.equal(await filterButton.getAttribute("aria-label"), active ? "Filters and services, 1 active filter" : "Filters and services");
    assert.equal(await p.locator(".intro").getByRole("button", { name: "My services" }).count(), 0);
    for (const width of [320, 360, 393, 768, 1280, 390]) {
      await p.setViewportSize({ width, height: 844 });
      const fits = await filterButton.evaluate(button => {
        const box = button.getBoundingClientRect();
        const field = button.parentElement.querySelector("form[role=search]").getBoundingClientRect();
        const icon = button.querySelector("svg").getBoundingClientRect();
        const size = innerWidth <= 360 ? 44 : 48;
        return !button.textContent.trim() && box.width === size && box.height === size &&
          field.height === size && field.width >= 200 && Math.abs(field.top - box.top) < 1 &&
          box.left >= field.right + 8 && box.right <= innerWidth &&
          Math.abs(icon.left + icon.width / 2 - box.left - box.width / 2) < 1 &&
          Math.abs(icon.top + icon.height / 2 - box.top - box.height / 2) < 1;
      });
      assert.ok(fits, `One centred sliders icon beside the search field at ${width}px`);
    }
  };
  const errors = [],
    writes = [],
    queries = [];
  const shot = async (name) => {
    if (process.env.SCENE_CAPTURES)
      await p.screenshot({ path: path.join(process.env.SCENE_CAPTURES, name + ".png") });
  };
  const widths = async (name) => {
    for (const width of [320, 390, 1280, 390]) {
      await p.setViewportSize({ width, height: 844 });
      await noOverflow(p);
      if (name === "cosy") {
        for (const title of ["ASTRO BOT", "Microsoft Flight Simulator 2024"]) {
          const card = p.locator(".game-picks .game-search-card").filter({ hasText: title });
          const image = card.locator(".poster-wrap img");
          await image.scrollIntoViewIfNeeded();
          await image.evaluate((img) => img.decode());
          const fit = await image.evaluate((img) => {
            const frame = img.closest(".poster-wrap").getBoundingClientRect();
            const bounds = img.getBoundingClientRect();
            return getComputedStyle(img).objectFit === "cover" &&
              ["top", "bottom", "left", "right"].every((edge) => Math.abs(bounds[edge] - frame[edge]) < 1);
          });
          assert.ok(fit, `${title} should fill its card at ${width}px`);
          assert.equal(await card.locator(".pick-meta .save-button").count(), 1);
        }
        await p.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      }
      assert.equal(
        await p.locator("dialog[open]").evaluateAll((dd) => dd.some((d) => d.scrollWidth > d.clientWidth + 1)),
        false,
      );
      if (width !== 320) await shot(name + width);
    }
  };
  let mutual = false;
  try {
    f.document = document;
    p.on("pageerror", (e) => errors.push(e.message));
    await p.emulateMedia({ reducedMotion: "reduce" });
    await p.route("**/api/**", (route) => {
      const url = new URL(route.request().url());
      const send = (json) => route.fulfill({ json });
      if (url.pathname === "/api/for-you") return send({ picks: [] });
      if (url.pathname === "/api/discover") return send({ titles: [], genres: [] });
      if (url.pathname === "/api/manga") return send({ manga: [], chapters: [], hasMore: false });
      if (url.pathname === "/api/friends") {
        if (route.request().method() !== "GET") writes.push(route.request().method());
        return send({
          friends: [
            {
              id: "friend",
              name: "Sam",
              sharing: true,
              sharedByThem: mutual,
              following: true,
              common,
              receiving: false,
            },
          ],
          picks: [],
          invite: null,
        });
      }
      if (url.pathname === "/api/search" && url.searchParams.has("stream")) {
        queries.push(url.searchParams.get("q"));
        return route.fulfill({
          contentType: "application/x-ndjson",
          body:
            JSON.stringify({
              type: "complete",
              result: {
                titles: [saved[0]],
                page: 1,
                hasMore: false,
                interpretation: "titles like Stranger Things",
              },
            }) + "\n",
        });
      }
      return route.fallback();
    });
    await p.goto(origin);
    await p.locator(".mobile-nav button").first().waitFor();
    if (await b("Essential only").isVisible()) await b("Essential only").click();
    await nav("Search");
    await checkFilterButton(false);
    await filterButton.click();
    const netflix = sheet.getByRole("button", { name: "Netflix", exact: true });
    await netflix.click();
    assert.equal(await netflix.getAttribute("aria-pressed"), "true");
    await p.keyboard.press("Escape");
    await filterButton.click();
    assert.equal(await netflix.getAttribute("aria-pressed"), "false");
    await p.getByRole("combobox", { name: "From year", exact: true }).selectOption("2020");
    await b("Show results").click();
    await sheet.waitFor({ state: "hidden" });
    await checkFilterButton(true);
    await b("Clear all").click();
    await p.locator(".search-ideas summary").click();
    await widths("ideas");
    await b("A cosy game for a Sunday afternoon").click();
    await p.locator(".game-picks .game-search-card").first().waitFor();
    await widths("cosy");
    assert.equal(queries.length, 0);
    const slots = await p
      .locator(".game-picks .poster-wrap")
      .evaluateAll((cards) => cards.map((card) => card.getBoundingClientRect().height));
    assert.ok(slots.length > 1 && Math.max(...slots) - Math.min(...slots) < 1);
    await b("Clear search").click();
    await p.locator(".search-ideas summary").click();
    await b("Manga similar to Death Note").click();
    await b("01 Monster").waitFor();
    await widths("reads");
    assert.equal(queries.length, 0);
    await b("Clear search").click();
    await p.locator(".search-ideas summary").click();
    await b("Something like Stranger Things").click();
    await p.locator(".search-interpretation").waitFor();
    assert.equal(queries[0], "Something like Stranger Things");
    await b("Clear search").click();
    await filterButton.click();
    await netflix.click();
    await b("Manage my services").click();
    await p.locator(".sub-heading").click();
    await p.locator(".sub-total").getByText("£18.15").waitFor();
    await widths("cost");
    await p.locator(".sub-line").filter({ hasText: "Netflix" }).click();
    await widths("price");
    await p.getByLabel("Price (£)").fill("14.50");
    await b("Save price").click();
    await p.getByText("£22.75").waitFor();
    await p.locator(".sub-body article").filter({ hasText: "Netflix" }).locator(".sub-list").click();
    assert.equal(await p.locator(".sub-title").count(), 2);
    await b("Done").click();
    await netflix.waitFor();
    assert.equal(await netflix.getAttribute("aria-pressed"), "true");
    await b("Close filters").click();
    await nav("Library");
    await b("Friends").click();
    await p.getByText("Waiting for Sam to agree.").waitFor();
    assert.equal(await p.locator(".together").count(), 0);
    mutual = true;
    await b("Refresh friends").click();
    await p.locator(".together-title").waitFor();
    await b("45 min").click();
    assert.match(await p.locator(".together-title").innerText(), /The Bear/);
    await b("Any").click();
    const first = await p.locator(".together-title").innerText();
    await b("Another pick").click();
    assert.notEqual(await p.locator(".together-title").innerText(), first);
    await widths("friends");
    assert.deepEqual(errors, []);
    assert.deepEqual(writes, []);
    assert.equal(projectLibrary(f.document).serviceCosts.netflix.amount, 1450);
    console.log(
      "PASS Browser search shortcuts, subscription editing, saved overlap, mutual consent, private picks and responsive layouts.",
    );
  } catch (e) {
    await shot("plus-failed");
    console.error(errors, (await p.locator("body").innerText()).slice(0, 850));
    throw e;
  } finally {
    await browser.close();
  }
}
server()
  .then(browserTest)
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
