// Run against the local Worker with the compiled fixtures used by mobile-flows.cjs.
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require(process.env.SCENE_PLAYWRIGHT_PATH || "playwright");
const { fixture, origin, noOverflow } = require("./mobile-flows.cjs");
const { emptyLibrary, applyOperations } = require(path.resolve(process.argv[2], "lib/library-state.js"));
const { titles } = require(path.resolve(process.argv[2], "lib/catalogue.js"));

async function motion(locator, name, enabled) {
  await locator.waitFor();
  const names = await locator.evaluate(el => getComputedStyle(el).animationName.split(/,\s*/));
  assert.equal(names.includes(name), enabled, `${name} in ${names}`);
}

async function run(browser, width) {
  const size = { width, height: 844 };
  const signedOut = await fixture(browser, false);
  const entry = signedOut.page;
  await entry.setViewportSize(size);
  await entry.emulateMedia({ reducedMotion: "no-preference" });
  await entry.goto(origin);
  const brand = entry.locator(".entry-stage .scene-acid");
  const panorama = entry.locator(".entry-panorama img");
  await motion(brand, "scene-wordmark-enter", true);
  await motion(panorama, "scene-art-settle", true);
  await entry.getByLabel("Email address").waitFor();
  assert.equal(await entry.locator(".account-form").evaluate(el => getComputedStyle(el).animationName), "none");
  await noOverflow(entry);
  await entry.emulateMedia({ reducedMotion: "reduce" });
  await motion(brand, "scene-wordmark-enter", false);
  await motion(panorama, "scene-art-settle", false);
  await signedOut.context.close();

  const signedIn = await fixture(browser, true);
  const page = signedIn.page;
  const film = { ...titles.find(t => t.kind === "movie"), name: "Motion sample",
    backdrop: origin + "/branding/scene-cinema.webp" };
  signedIn.document = applyOperations(emptyLibrary(), [
    { type: "onboard", value: true },
    { type: "title", title: film, fields: { saved: true } },
  ]);
  await page.route(url => url.pathname === "/api/title/" + film.id, route => route.fulfill({ json: { title: film } }));
  await page.setViewportSize(size);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(origin);
  const nav = page.locator(width < 801 ? ".daylight-mobile-nav" : ".desktop-nav");
  await nav.waitFor();
  const consent = page.getByRole("button", { name: "Essential only" });
  if (await consent.isVisible()) await consent.click();
  const library = nav.getByRole("button", { name: "Library", exact: true });
  const home = nav.getByRole("button", { name: "Home", exact: true });
  const box = await library.boundingBox();
  if (width < 801) await library.tap();
  else await library.press("Enter");
  await motion(library.locator("svg"), "scene-nav-lift", true);
  await motion(home.locator("svg"), "scene-nav-lift", false);
  assert.deepEqual(await library.boundingBox(), box, "Selecting a tab keeps the target in place");
  await home.click();
  const card = page.getByRole("button", { name: "Open Motion sample", exact: true });
  if (width < 801) await card.tap();
  else await card.press("Enter");
  const art = page.locator(".title-modal[open] .title-landscape[data-ready]");
  await motion(art, "scene-art-arrive", true);
  await motion(art, "scene-art-settle", true);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await motion(art, "scene-art-settle", false);
  await page.keyboard.press("Escape");
  await library.click();
  await motion(library.locator("svg"), "scene-nav-lift", false);
  await noOverflow(page);
  await signedIn.context.close();
  console.log("PASS", width, "sign-in, navigation, backdrop, keyboard, touch and reduced motion");
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.SCENE_CHROMIUM });
  try {
    for (const width of [390, 1280]) await run(browser, width);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
