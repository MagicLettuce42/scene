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
  const errors = [], requests = [];
  try {
    p.setDefaultTimeout(18000);
    p.on("pageerror", e => errors.push(e.message.slice(0, 130)));
    p.on("request", r => {
      const url = new URL(r.url());
      if (url.protocol.startsWith("http") && ((url.origin !== origin && !url.href.startsWith("https://image.tmdb.org/t/p/w300/")) || url.pathname === "/api/search" || /data:image|\.png\?secret|.*base64|private-file/.test(r.url() + (r.postData() || ""))))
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
    const refImage = "public/branding/screening-room.webp";
    const frameUrl = "https://image.tmdb.org/t/p/w300/";
    const groups = [], feeds = [];
    let offline = false;
    await p.route("**/api/search/popular?*", r => {
      const params = new URL(r.request().url()).searchParams;
      feeds.push(params.get("gaming"));
      assert.equal(params.get("region"), "GB");
      assert.equal(r.request().method(), "GET");
      const films = Array.from({ length:10 }, (_,i) => ({
        ...titles[0], id:"tmdb-movie-" + (100+i), name:"Candidate " + i, kind:"movie", poster:null, backdrop:null,
      }));
      return r.fulfill({json:{ titles:films, games:[{id:"igdb-77", name:"QA Game", image:""}] }});
    });
    await p.route("**/api/search/frames?*", r => {
      const params = new URL(r.request().url()).searchParams;
      const ids = params.getAll("id");
      assert([...params.keys()].every(k => k === "id") && ids.length <= 3 && ids.length > 0);
      assert.equal(r.request().method(), "GET");
      groups.push(ids);
      if (offline) return r.fulfill({status:503,json:{}});
      const frames = Object.fromEntries(ids.map(id => [id, [
        frameUrl + (["tmdb-tv-123","tmdb-movie-109"].includes(id) ? "reference" :
          ["tmdb-movie-101","tmdb-movie-102"].includes(id) ? "shared" : "other") + ".jpg",
        "https://bad.invalid/other.jpg",
      ]]));
      return r.fulfill({json:{frames}});
    });
    await p.route(frameUrl + "*.jpg", r => {
      assert(!r.request().headers().authorization);
      const image = r.request().url().endsWith("other.jpg") ? "public/posters/film-interstellar.jpg" : refImage;
      return r.fulfill({path:image,headers:{"Access-Control-Allow-Origin":"*"}});
    });
    const click = (scope, name) => scope.getByRole("button", { name, exact:true }).first().click();
    const panel = p.locator(".ss-finder");
    const button = name => click(panel, name);
    const enter = async () => {
      await p.goto(origin);
      await p.locator("nav:visible").first().waitFor();
      await click(p.locator("nav:visible"), "Search");
      await click(p, "Search by screenshot");
      await panel.locator("input[type=file]").setInputFiles(refImage);
      await panel.locator(".ss-stills").waitFor();
      await noOverflow(p);
    };
    await p.setViewportSize(engine === webkit ? {width:390,height:844} : {width:1380,height:930});
    await enter();
    assert.equal(groups.length + feeds.length, 0);
    await button("Saved");
    await panel.getByText("QA Series",{exact:true}).waitFor();
    await button("Compare image"); await button("Show screenshot");
    await button("Search another title");
    await button("Popular");
    await panel.getByText("No clear match among 9 popular titles.").waitFor();
    assert.equal(groups.length,4);
    assert(groups.slice(1).flat().includes("igdb-77"));
    await p.setViewportSize({width:320,height:670});
    await noOverflow(p);
    // The resolved panel is shorter. Scroll the old form right to the top
    // to reproduce an offscreen result on small phones.
    await panel.getByText("More popular").evaluate(b => b.scrollIntoView({block:"center"}));
    await button("More popular");
    await panel.getByText("Candidate 9",{exact:true}).waitFor();
    await p.waitForFunction(() => {
      const rect = document.querySelector(".ss-found h3")?.getBoundingClientRect();
      return rect && rect.top >= 60 && rect.bottom < innerHeight - 60;
    });
    assert.deepEqual(feeds,["1"]);
    assert.equal(groups.slice(1).flat().length,11);
    await noOverflow(p);
    await button("Close screenshot search");
    f.document = applyOperations(emptyLibrary(), [{type:"onboard",value:true},{type:"gaming",value:false}]);
    offline = true;
    await enter();
    assert.equal(await panel.getByRole("button",{name:"Saved",exact:true}).count(),0);
    await button("Popular");
    await panel.getByText(/No stills were available/).waitFor();
    assert.deepEqual(feeds,["1","0"]);
    assert(!groups.slice(-3).flat().includes("igdb-77"));
    assert.equal(f.writes,0);
    assert.deepEqual(errors, []); assert.deepEqual(requests, []);
    console.log(engine.name(), "PASS saved, popular, tied stills, paging, Gaming, offline, zero writes and bounded requests");
  } catch (e) {
    console.error("State", (await p.locator("body").innerText()).slice(0,400),errors,requests);
    throw e;
  } finally { await browser.close(); }
}
(async()=>{ await test(chromium); if (process.env.SCENE_TEST_WEBKIT === "1") await test(webkit); })()
.catch(e=>{ console.error(e.message.slice(0,360), e.stack?.split("\n").slice(-4)); process.exitCode=1; });
