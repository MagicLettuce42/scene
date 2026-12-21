// Browser integration. All identities, library writes and provider responses use fixtures.
/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium, webkit } = require(process.env.SCENE_PLAYWRIGHT_PATH || "playwright");
const { fixture, origin, noOverflow } = require("./mobile-flows.cjs");
const lib = name => require(path.resolve(process.argv[2], "lib", name + ".js"));
const { consentKey, policyVersion } = lib("privacy-consent");
const { titles } = lib("catalogue");
const { applyOperations, emptyLibrary } = lib("library-state");
/* eslint-enable @typescript-eslint/no-require-imports */

async function test(engine) {
  const browser = await engine.launch(engine === webkit ? { executablePath: webkit.executablePath() } :
    { executablePath: process.env.SCENE_CHROMIUM, args: ["--no-sandbox", "--disable-gpu"] });
  const f = await fixture(browser, true);
  const p = f.page;
  const errors = [], requests = [], queries = [];
  try {
    p.setDefaultTimeout(18000);
    p.on("pageerror", e => errors.push(e.message.slice(0, 130)));
    p.on("request", r => {
      const url = new URL(r.url());
      if (url.protocol.startsWith("http") && ((url.origin !== origin && url.href !== "https://image.tmdb.org/t/p/w300/remake.jpg") || /data:image|\.png\?secret|.*base64|private-file/.test(r.url() + (r.postData() || ""))))
        requests.push(url.pathname.slice(0, 60));
    });
    await p.addInitScript(([key, version]) => localStorage.setItem(key,
      JSON.stringify({ version, savedAt: Date.now(), performance: false })), [consentKey, policyVersion]);
    if (engine === webkit && origin.startsWith("http:")) {
      await p.route(origin + "/", async r => {
        const response = await r.fetch(), headers = response.headers();
        headers["content-security-policy"] = headers["content-security-policy"]?.replace(/upgrade-insecure-requests/g,"");
        return r.fulfill({ response, headers });
      });
    }
    await p.route("**/api/search?*", r => {
      const q = new URL(r.request().url()).searchParams.get("q");
      queries.push(q);
      return r.fulfill({ json: { titles: [1982, 2011].map(year => ({
        ...titles[0], id: "tmdb-movie-" + year, kind: "movie", name: q, year, poster: null,
      })) } });
    });
    await p.route("**/api/games?*", r => {
      const q = new URL(r.request().url()).searchParams.get("q");
      queries.push(q);
      return r.fulfill({ json: { mode: "igdb", games: [{
        id: "igdb-981112", name: q, source: "igdb", image: "", sourceUrl: "https://www.igdb.com/games/the-thing",
        platforms: ["pc"], genre: "Adventure", checked: "2026-12-21", summary: "", released: true,
      }] } });
    });
    const click = (scope, name) => scope.getByRole("button", { name, exact: true }).first().click();
    const enter = async () => {
      await p.goto(origin);
      await p.locator("nav:visible").first().waitFor();
      await click(p.locator("nav:visible"), "Search");
      await click(p, "Search by screenshot");
    };
    await p.setViewportSize(engine === webkit ? { width: 390, height: 844 } : { width: 1380, height: 930 });
    await enter();
    const panel = p.locator(".ss-finder");
    const button = name => click(panel, name);
    const upload = file => panel.locator("input[type=file]").setInputFiles(file);
    await button("Film");
    await panel.getByText("Dune", { exact:true }).waitFor();
    await button("TV series");
    await panel.getByText("Severance", { exact:true }).waitFor();
    await button("Game");
    await panel.getByText("Cyberpunk 2077", { exact:true }).waitFor();
    await button("Compare image"); await button("Show screenshot");
    await upload("public/posters/film-interstellar.jpg");
    await panel.getByText("Interstellar", { exact:true }).waitFor();
    await noOverflow(p);
    await upload({name:"broken.jpeg", mimeType:"image/jpeg", buffer:Buffer.from("invalid")});
    await panel.getByRole("alert").waitFor();
    const png = await p.evaluate(() => {
      const c = document.createElement("canvas"); c.width = 760; c.height = 360;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#111"; ctx.fillRect(0, 0, c.width, c.height);
      ctx.font = "bold 65px sans-serif"; ctx.fillStyle = "#fff";
      ctx.fillText("THE THING", 130, 205);
      return c.toDataURL().split(",")[1];
    });
    const shot = {name:"private-file.png", mimeType:"image/png", buffer:Buffer.from(png, "base64")};
    let comparisons = 0;
    await p.route("**/api/search/frames?*", r => {
      const ids = new URL(r.request().url()).searchParams.getAll("id");
      assert(ids.every(id => ["tmdb-movie-1982","tmdb-movie-2011","igdb-981112"].includes(id)));
      comparisons++;
      return r.fulfill({ json: { frames: {
        "tmdb-movie-2011": ["https://image.tmdb.org/t/p/w300/remake.jpg", "https://untrusted.invalid/bad.jpg"],
      } } });
    });
    await p.route("https://image.tmdb.org/t/p/w300/remake.jpg", r =>
      r.fulfill({ body:shot.buffer, headers: { "Access-Control-Allow-Origin": "*" }, contentType:"image/png" }));
    await upload(shot);
    await button("Cancel search");
    await panel.getByText("What’s on screen?").waitFor();
    await upload(shot);
    const query = panel.getByLabel("Title to search");
    await query.waitFor({timeout:30000});
    assert.match(await query.inputValue(), /THE THING/i);
    assert.equal(queries.length, 0);
    assert.equal(f.writes, 0);
    await query.fill("The Thing"); await button("Search catalogue");
    await panel.getByText("Image matched").waitFor();
    assert.equal(comparisons, 1);
    await panel.locator(".ss-title p").filter({hasText:"2011"}).waitFor();
    await button("The Thing · Film 1982");
    await panel.getByText("Catalogue result").waitFor();
    await button("The Thing · Game");
    await panel.getByText("Game data from IGDB").waitFor();
    assert.deepEqual(queries, ["The Thing", "The Thing"]);
    for (const width of [320, 390, 780, 1060, 1420]) {
      await p.setViewportSize({width,height:870});
      await noOverflow(p);
      assert(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1), "Overflow at " + width);
    }
    await button("Play later");
    await panel.getByText("In My games").waitFor();
    await p.waitForTimeout(1200);
    assert.equal(f.document.games["igdb-981112"], "later");
    assert.equal(f.document.gameDetails["igdb-981112"].name, "The Thing");
    await button("Clear screenshot");
    assert.equal(await panel.locator(".ss-capture img").count(), 0);
    await button("Close screenshot search");
    f.document = applyOperations(emptyLibrary(), [{ type:"onboard",value:true },{ type:"gaming",value:false }]);
    await enter();
    assert.equal(await panel.getByRole("button",{name:"Game",exact:true}).count(),0);
    await upload(shot); await query.waitFor({timeout:30000});
    await query.fill("The Thing"); await button("Search catalogue");
    await panel.getByText("The Thing",{exact:true}).waitFor();
    assert.equal(queries.length, 3);
    assert.deepEqual(errors, []); assert.deepEqual(requests, []);
    console.log(engine.name(), "PASS art, OCR, confirmed queries only, remakes, game snapshot, Gaming off, cancellation, five widths");
  } catch (e) {
    console.error("State", (await p.locator("body").innerText()).slice(0,400),errors,requests);
    throw e;
  } finally { await browser.close(); }
}
(async()=>{ await test(chromium); if (process.env.SCENE_TEST_WEBKIT === "1") await test(webkit); })()
.catch(e=>{ console.error(e.message.slice(0,360), e.stack?.split("\n").slice(-4)); process.exitCode=1; });
