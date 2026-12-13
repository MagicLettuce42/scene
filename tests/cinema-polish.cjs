// Run against the local Worker and the mobile-flows fixture, never a live account.
const assert = require("node:assert/strict"),
  path = require("node:path");
const { chromium } = require(process.env.SCENE_PLAYWRIGHT_PATH || "playwright");
const { fixture, origin, noOverflow } = require("./mobile-flows.cjs");
const lib = (name) => require(path.resolve(process.argv[2], "lib", name + ".js"));
const { titles } = lib("catalogue");
const { emptyLibrary, applyOperations } = lib("library-state");
const movie = titles.find((t) => t.name === "Dune");
const art = titles.find((t) => t.name === "Severance");
const netflix = {
  name: "Netflix",
  key: "netflix",
  type: "sub",
  url: "https://www.justwatch.com/uk/movie/dune-2020",
};
const offer = { ...netflix, name: "Disney Plus", key: "disney" };
const data = {
  ...movie,
  dataSource: "tmdb",
  rating: 8.1,
  id: "tmdb-movie-400",
  tmdbId: 400,
  poster: origin + art.poster,
  availabilityRegion: "GB",
  live: true,
  checked: new Date().toISOString(),
  backdrop: origin + movie.poster,
  offers: [],
};
const long = {
  ...data,
  id: "tmdb-movie-401",
  tmdbId: 401,
  name: "The Extraordinary Adventures of an Unexpectedly Long Title That Needs More Than One Line",
  backdrop: origin + "/bad-backdrop.jpg",
  offers: [netflix],
};
const empty = {
  ...data,
  id: "tmdb-movie-402",
  tmdbId: 402,
  poster: origin + "/missing-art.jpg",
  name: "Missing artwork",
  backdrop: null,
};
const docs = [data, long, empty];
const prepare = (style) =>
  applyOperations(emptyLibrary(), [
    { type: "onboard", value: true },
    { type: "theme", value: "daylight" },
    { type: "home", fields: { titleStyle: style } },
    { type: "service", key: "netflix", value: true },
    ...docs.map((title) => ({ type: "title", title, fields: { saved: true } })),
  ]);
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.SCENE_CHROMIUM,
    args: ["--no-sandbox", "--disable-gpu", "--no-proxy-server"],
  });
  const errors = [];
  try {
    for (const style of ["cinema", "gallery", "quick"]) {
      const f = await fixture(browser, true),
        p = f.page;
      f.document = prepare(style);
      p.on("pageerror", (e) => errors.push(e.message));
      const b = (name) => p.getByRole("button", { name, exact: true });
      p.setDefaultTimeout(5000);
      let resolveInfo, resolveExtras;
      const info = new Promise((r) => {
          resolveInfo = r;
        }),
        extras = new Promise((r) => {
          resolveExtras = r;
        });
      await p.route("**/api/title/**", async (route) => {
        const url = new URL(route.request().url());
        const row = docs.find((t) => url.pathname.includes(t.id));
        if (!row) return route.fallback();
        if (url.pathname.includes("/extras")) {
          await extras;
          return route.fulfill({
            json: {
              cast: [],
              directors: [],
              recommendations: [long],
              trailer: { name: "Sample", url: "https://www.youtube.com/watch?v=sample" },
            },
          });
        }
        await info;
        return route.fulfill({ json: { title: { ...row, offers: [netflix, offer] } } });
      });
      await p.goto(origin);
      await p.locator(".mobile-nav").waitFor();
      if (await b("Essential only").isVisible()) await b("Essential only").click();
      await p.locator(".mobile-nav").getByRole("button", { name: "Library" }).click();
      await b("Film & TV watchlist").click();
      const open = (name) =>
        p
          .getByRole("button", { name: new RegExp("^View " + name + ",") })
          .first()
          .click();
      await open("Dune");
      const modal = p.locator(".title-modal[open]");
      await modal.locator(".film-check").waitFor();
      assert.equal(await modal.locator(".film-empty").count(), 0);
      assert.equal(await modal.locator(".film-check").evaluate((e) => e.offsetHeight), 68);
      await modal.locator(".film-cast > summary").click();
      await modal.locator(".cast-loading").waitFor();
      resolveInfo();
      resolveExtras();
      await modal.locator(".film-service").waitFor();
      assert.equal(await modal.locator(".film-check").count(), 0);
      assert.equal(await modal.locator(".film-service").count(), 1);
      assert.doesNotMatch(await modal.innerText(), /Disney Plus/);
      await modal.locator(".film-cast > summary").click();
      await modal.evaluate((el) => (el.scrollTop = 0));
      await modal.locator(".title-landscape[data-ready]").waitFor({ state: "attached" });
      assert.equal(await modal.evaluate((e) => e.closest("[data-title-style]").dataset.titleStyle), style);
      const check = async (label, width) => {
        await p.setViewportSize({ width, height: 844 });
        await noOverflow(p);
        const metrics = await modal.evaluate((el) => {
          const heading = el.querySelector("h2").getBoundingClientRect();
          const close = el.querySelector(".close-dialog").getBoundingClientRect();
          const box = el.getBoundingClientRect();
          return {
            overflow: el.scrollWidth - el.clientWidth,
            overlap: heading.top < close.bottom && heading.right > close.left,
            inside: heading.right <= box.right + 1 && heading.left >= box.left - 1,
            size: Math.min(close.height, close.width),
          };
        });
        assert(
          metrics.overflow <= 1 && metrics.inside && !metrics.overlap && metrics.size >= 44,
          JSON.stringify({ metrics, label, width, style }),
        );
        if (process.env.SCENE_CAPTURES && [390, 1280].includes(width))
          await p.screenshot({
            path: path.join(process.env.SCENE_CAPTURES, "polish-" + style + label + width + ".png"),
          });
      };
      for (const width of [320, 390, 768, 1280, 390]) await check("still", width);
      await modal.locator(".film-cast > summary").click();
      await modal.locator(".related-row .poster-open").first().click();
      await modal.locator(".no-landscape .hero-print img[data-ready]").waitFor({ state: "attached" });
      await p.waitForFunction(() => document.activeElement?.id === "dialog-title");
      assert.equal(await modal.locator(".title-hero").count(), 1);
      assert.equal(await modal.evaluate((e) => e.scrollTop), 0);
      for (const width of [320, 390, 1280, 390]) await check("long", width);
      await p.setViewportSize({ width:390, height:480 });
      await modal.locator(".film-more > summary").click();
      await modal.evaluate((el) => (el.scrollTop = el.scrollHeight));
      await modal.locator(".film-bar-name").waitFor();
      await b("Close dialog").click();
      await p.emulateMedia({ reducedMotion: "reduce" });
      await open("Missing artwork");
      await modal.locator(".hero-print .poster-fallback").waitFor({ state: "attached" });
      assert.equal(await modal.locator(".hero-print").isVisible(), false);
      assert.equal(await modal.evaluate((el) => el.getAnimations({ subtree: true }).length), 0);
      await p.keyboard.press("Escape");
      await modal.waitFor({ state: "hidden" });
      await f.context.close();
      console.log(
        "PASS",
        style,
        "details, pending lookups, filtering, long names, title focus, missing artwork, reduced motion and layout at 320–1280px",
      );
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
