// Use the compiled modules and local Worker from tests/search-and-services.cjs.
/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { chromium, webkit } = require(process.env.SCENE_PLAYWRIGHT_PATH || "playwright");
const { fixture, origin, noOverflow } = require("./mobile-flows.cjs");
const lib = name => require(path.resolve(process.argv[2], "lib", name + ".js"));
const { applyOperations, emptyLibrary } = lib("library-state");
const { titles } = lib("catalogue");
/* eslint-enable @typescript-eslint/no-require-imports */
const saved = ["netflix", "netflix", "disney", "disney", "apple", "apple", "apple"].map((key, i) => ({
  ...titles[6 + i], availabilityRegion: "GB", live: true,
  checked: new Date(Date.now() - (i === 4 ? 90000000 : 0)).toISOString(),
  offers: [{ key, name: key, type: "sub", url: "https://example.invalid" }],
}));
const document = applyOperations(emptyLibrary(), [
  { type: "onboard", value: true }, { type: "theme", value: "daylight" },
  ...["netflix", "disney"].map(key => ({ type: "service", key, value: true })),
  ...saved.map((title, i) => ({ type: "title", title, fields: { saved: true, watched: i === 5, hidden: i === 6 } })),
  ...["netflix", "disney"].map((key, i) => ({
    type: "service-cost", region: "GB", key, value: { amount: i ? 600 : 800, cycle: "month" },
  })),
]);

async function run(engine) {
  const phone = engine === webkit;
  const browser = await engine.launch(phone ? { executablePath: webkit.executablePath() } : {
    executablePath: process.env.SCENE_CHROMIUM || "/usr/bin/chromium", args: ["--no-sandbox","--disable-gpu"],
  });
  const f = await fixture({
    newContext: options => browser.newContext({ ...options, isMobile: phone, hasTouch: phone }),
  }, true);
  const p = f.page, errors = [];
  p.on("pageerror", e => errors.push(e.message));
  f.document = document;
  const btn = name => p.getByRole("button", { name, exact: typeof name === "string" }).first();
  const press = async name => phone ? btn(name).tap() : btn(name).click();
  const text = sel => p.locator(sel).innerText();
  const initialWidth = phone ? 390 : 1360;
  const size = width => p.setViewportSize({ width, height: 890 });
  async function capture(label) {
    if (!process.env.SCENE_CAPTURES) return;
    await p.locator(".service-planner").evaluate(el => el.scrollIntoView({block:"start"}));
    await p.screenshot({ path: path.join(process.env.SCENE_CAPTURES, label + "-" + engine.name() + ".png") });
  }
  let attempts = 0;
  try {
    await p.emulateMedia({ reducedMotion: "reduce" });
    await p.route("**/api/library/refresh**", r => {
      attempts++;
      assert.deepEqual(r.request().postDataJSON().ids, [saved[4].id]);
      return attempts === 1 ? r.fulfill({status:503,json:{}}) :
        r.fulfill({ json: { titles: [{ ...saved[4], checked:new Date().toISOString() }], failed:0 } });
    });
    // WebKit upgrades loopback HTTP assets to HTTPS under the production CSP.
    if (phone && /^http:\/\/127\.0\.0\.1:/.test(origin)) {
      await p.route(origin + "/", async r => {
        const response = await r.fetch(), headers = response.headers();
        if (headers["content-security-policy"]) {
          headers["content-security-policy"] = headers["content-security-policy"].replace(/upgrade-insecure-requests/g, "");
        }
        return r.fulfill({ response, headers });
      });
    }
    await size(initialWidth);
    await p.goto(origin);
    await p.locator(phone ? ".mobile-nav button" : ".header-actions .daylight-settings:visible,.header-actions .account-profile-link:visible").first().waitFor();
    if (await btn("Essential only").isVisible()) await press("Essential only");
    if (phone) {
      await p.locator("nav:visible").getByRole("button",{name:"Search",exact:true}).first().tap();
      await press("Filters and services");
      await press("Manage my services");
    } else {
      await p.locator(".header-actions .daylight-settings:visible,.header-actions .account-profile-link:visible").first().click();
      await p.locator(".account-menu").waitFor();
      if (await p.locator(".account-back:visible").count()) await p.locator(".account-back:visible").click();
      await p.locator("#settings-region-link").click();
    }
    await press(/My subscriptions/);
    const previous = f.writes;
    await press("Service planner");
    await p.locator(".sp-result").waitFor();
    await capture("overview");
    assert.match(await text(".sp-result"), /4 of 5/);
    assert.match(await text(".sp-outside"), /Check availability/);
    await press(/Check availability/);
    await p.getByText(/Couldn’t finish checking/).waitFor();
    await press(/Check availability/);
    await p.getByText(/Try adding Apple TV/).waitFor();
    if (!await p.getByLabel("Try another service").isVisible()) await press(/Services & prices/);
    await p.getByLabel("Try another service").selectOption("apple");
    const apple = p.getByLabel("Apple TV monthly price");
    await apple.fill("1e2");
    assert.ok(await p.locator(".sp-error").isVisible());
    await apple.fill("10.00");
    await p.getByRole("slider",{name:"Monthly limit"}).fill("12");
    if (!await btn("Interstellar").isVisible()) await press(/Watchlist .*selected/i);
    await capture("settings");
    assert.equal(await text(".sp-result strong"), "£24");
    assert.match(await text(".sp-result"), /5 of 5/);
    for (const width of [320, 360, 390, 768, 866, 1280, initialWidth]) {
      await size(width);
      await noOverflow(p);
      const over = await p.locator("dialog[open],.service-planner,.service-planner button,.sp-options,.sp-layout,.sub-body>.scene-segments").evaluateAll(
        els => els.filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 2).map(el => el.className)
      );
      assert.deepEqual(over, [], "Overflow at " + width + "px " + over);
      if (width === 320) await capture("narrow");
    }
    await press(/Current setup/);
    assert.equal(await text(".sp-result strong"), "£42");
    assert.match(await text(".sp-result"), /4 of 5/);
    await press(/Suggested plan/);
    await press("Keep Netflix every month");
    assert.match(await text(".sp-result"), /2 of 5/);
    await press(/Try £18/);
    assert.equal(await text(".sp-result strong"), "£40");
    const [file] = await Promise.all([p.waitForEvent("download"), press("Download plan")]);
    const output = fs.readFileSync(await file.path(),"utf8");
    assert.match(output,/£40.00/);
    assert.match(output,/The Wild Robot/);
    assert.doesNotMatch(output,/Grand Budapest|Ted Lasso/);
    await press("Interstellar");
    assert.match(await text(".sp-result"), /4 of 4/);
    await p.getByRole("slider",{name:"Monthly limit"}).fill("0");
    assert.match(await text(".sp-result"), /Above your limit/);
    await press("Clear all");
    assert.equal(await p.locator(".sp-month").count(), 0);
    assert.equal(await btn("Download plan").count(), 0);
    await press("Reset");
    assert.match(await text(".sp-result"), /4 of 5/);
    await press("Test a pause");
    await p.locator(".service-compare").waitFor();
    await press("Overview");
    await p.locator(".sub-total").waitFor();
    assert.equal(f.writes, previous);
    assert.deepEqual(errors, []);
    console.log(engine.name(), "PASS subscription navigation, refresh retry, prices, locks, selection, budgets, download, layout and no writes");
  } catch (e) {
    if (process.env.SCENE_CAPTURES) await p.screenshot({path:path.join(process.env.SCENE_CAPTURES,"error-"+engine.name()+".png")});
    console.error(engine.name(), e.message.slice(0,460),e.stack.split("\n").slice(-3));
    process.exitCode = 1;
  } finally { await browser.close(); }
}
Promise.all([run(chromium), ...(process.env.SCENE_TEST_WEBKIT ? [run(webkit)] : [])]).catch(e => {
  console.error(e); process.exitCode = 1;
});
