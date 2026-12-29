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
    const sharedFile = "tmdb-movie-102-0-reference.jpg";
    const groups = [], feeds = [];
    const downloads = [];
    let offline = false, extended = false, failExtra = false, sharedSource = false;
    // Optional because these cases exercise the real comparison and action deadlines.
    const slow = process.env.SCENE_TEST_SLOW_STILLS === "1";
    let hold = "", interruption = "", slowFeed = false;
    await p.route("**/api/search/popular?*", async r => {
      if (slowFeed) await new Promise(resolve => setTimeout(resolve, 12000));
      const params = new URL(r.request().url()).searchParams;
      feeds.push(params.get("gaming"));
      assert.equal(params.get("region"), "GB");
      assert.equal(r.request().method(), "GET");
      const films = Array.from({ length:10 }, (_,i) => ({
        ...titles[0], id:"tmdb-movie-" + (100+i), kind:"movie", backdrop:null,
        poster:sharedSource && i===3 ? "https://image.tmdb.org/t/p/w500/" + sharedFile : null,
        name:i===1 || i===2 ? "QA Editions" : "Candidate " + i, year:i===1 ? 1980 : 2020,
      }));
      return r.fulfill({json:{ titles:films, games:[{id:"igdb-77", name:"QA Game", image:""}] }});
    });
    await p.route("**/api/search/frames?*", async r => {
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
      if (extended) for (const id of ids) {
        // Two tied first-pass matches in Popular. On the next pass a third
        // title would win if the client discarded the original evidence.
        const shared = ["tmdb-movie-101","tmdb-movie-102"].includes(id);
        const later = ["tmdb-tv-123","tmdb-movie-100"].includes(id);
        frames[id] = Array.from({length:6}, (_,i) => frameUrl + id + "-" + i +
          (shared && i === 0 || later && i === 3 ? "-reference.jpg" : "-other.jpg"));
        if (sharedSource) {
          frames[id] = Array.from({length:6}, (_,i) => frameUrl + id + "-" + i + "-other.jpg");
          // The same URL appears in the first and sixth slots of two
          // different metadata batches. Neither edition should win.
          if (shared) frames[id][id === "tmdb-movie-101" ? 0 : 5] = frameUrl + sharedFile;
          // The third title uses a different size of the same file as its
          // poster, after five stills. It belongs in the first choice too.
          if (id === "tmdb-movie-103") frames[id].pop();
        }
        frames[id].splice(1,0,frames[id][0],"https://bad.invalid/extra.jpg");
      }
      if (ids.includes("tmdb-movie-102")) {
        if (interruption === "provider") return r.fulfill({json:{frames,incomplete:true}});
        if (interruption === "missing") delete frames["tmdb-movie-102"];
        if (interruption === "slow gallery") {
          await new Promise(resolve => setTimeout(resolve,13000));
          return r.abort().catch(() => {});
        }
      }
      return r.fulfill({json:{frames}});
    });
    await p.route(frameUrl + "*.jpg", async r => {
      assert(!r.request().headers().authorization);
      downloads.push(r.request().url());
      if (hold && r.request().url().endsWith(hold)) {
        hold = "";
        await new Promise(resolve => setTimeout(resolve,13000));
        return r.abort().catch(() => {});
      }
      if (r.request().url().endsWith(sharedFile)) {
        if (interruption === "disconnect") return r.abort("connectionreset");
        if (interruption === "gone") return r.fulfill({status:404, headers:{"Access-Control-Allow-Origin":"*"}});
      }
      if (failExtra && r.request().url().endsWith("tmdb-tv-123-3-reference.jpg"))
        return r.fulfill({status:503,headers:{"Access-Control-Allow-Origin":"*"}});
      const image = r.request().url().endsWith("other.jpg") ? "public/posters/film-interstellar.jpg" : refImage;
      return r.fulfill({path:image,headers:{"Access-Control-Allow-Origin":"*"}});
    });
    const click = (scope, name) => scope.getByRole("button", { name, exact:true }).first().click();
    const panel = p.locator(".ss-finder");
    const button = name => click(panel, name);
    const openFinder = async () => {
      const launch = p.getByRole("button",{name:"Search by screenshot",exact:true});
      if (engine === webkit) await launch.tap();
      else await launch.press("Enter");
      await panel.locator("input[type=file]").setInputFiles(refImage);
      await panel.locator(".ss-stills").waitFor();
      assert.equal(await panel.getByRole("button",{name:"Resume check"}).count(),0);
      await noOverflow(p);
    };
    const enter = async () => {
      await p.goto(origin);
      await p.locator("nav:visible").first().waitFor();
      await click(p.locator("nav:visible"), "Search");
      await openFinder();
    };
    await p.setViewportSize(engine === webkit ? {width:390,height:844} : {width:1380,height:930});
    await enter();
    assert.equal(groups.length + feeds.length, 0);
    await button("Saved");
    await panel.getByText("QA Series",{exact:true}).waitFor();
    await button("Compare image"); await button("Show screenshot");
    await button("Search another title");
    extended = true;
    downloads.length = 0;
    // One title would appear to win outright if the check ignored its slow rival.
    if (slow) hold = sharedFile;
    await button("Popular");
    const resume = async (suffix, message, matched = false) => {
      await panel.getByRole("heading",{name:"Check paused"}).waitFor();
      await panel.getByText("1 image left in this check.").waitFor();
      const before = downloads.length;
      const metadata = groups.length;
      const field = panel.getByRole("textbox",{name:"Title to search"});
      await field.fill("Unconfirmed title");
      await noOverflow(p);
      await button("Resume check");
      await panel.getByText(message).waitFor();
      if (!matched) assert.equal(await field.inputValue(),"Unconfirmed title");
      assert.equal(downloads.length,before+1);
      assert.equal(groups.length,metadata);
      assert(downloads.at(-1).endsWith(suffix));
      assert(downloads.slice(0,before).includes(downloads.at(-1)));
    };
    if (slow) await resume(sharedFile,"Checked 9 popular titles.");
    await panel.getByText("Checked 9 popular titles.").waitFor();
    await panel.getByRole("heading",{name:"No clear match"}).waitFor();
    assert.equal(downloads.length,slow ? 28 : 27);
    assert.equal(new Set(downloads).size,27);
    assert(downloads.slice(0,9).every(url => url.includes("-0-")));
    assert(downloads.every(url => /-[012]-/.test(url)));
    const extra = panel.getByRole("button",{name:"Check more stills"});
    await extra.waitFor();
    await noOverflow(p);
    await p.setViewportSize({width:320,height:670});
    await noOverflow(p);
    if (slow) hold = "tmdb-movie-100-3-reference.jpg";
    await extra.click();
    if (slow) await resume("tmdb-movie-100-3-reference.jpg","Checked 9 popular titles, including extra stills.");
    await panel.getByText("Checked 9 popular titles, including extra stills.").waitFor();
    await panel.getByRole("heading",{name:"No clear match"}).waitFor();
    assert.equal(downloads.length,slow ? 56 : 54);
    assert.equal(new Set(downloads).size,54);
    assert.equal(await extra.count(),0);
    assert.equal(groups.length,4);
    assert(groups.slice(1).flat().includes("igdb-77"));
    extended = false;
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
    await button("Search another title");
    extended = true;
    // Recover only the missing batch. A second failure must keep the other
    // six titles without starting downloads or advancing the page.
    downloads.length = 0;
    const beforeGalleries = groups.length;
    const retryGallery = panel.getByRole("button",{name:"Resume check",exact:true});
    const failures = slow ? ["slow gallery","provider","missing"] : ["provider","missing"];
    for (const [attempt, failure] of failures.entries()) {
      interruption = failure;
      if (!attempt) await button("Popular");
      else if (engine === webkit) await retryGallery.tap();
      else await retryGallery.press("Enter");
      await panel.getByText(/Some titles couldn’t be checked/).waitFor();
      await panel.getByText("6 of 9 titles checked for stills.").waitFor();
      assert.equal(groups.length,beforeGalleries + 3 + attempt);
      assert.equal(downloads.length,0);
      assert.equal(await panel.getByRole("button",{name:"More popular"}).count(),0);
      assert.equal(await panel.locator(".ss-found,.ss-choices").count(),0);
      await noOverflow(p);
    }
    interruption = "gone";
    await retryGallery.click();
    await panel.getByText(/Some images are unavailable/).waitFor();
    const batches = groups.slice(beforeGalleries);
    const missed = batches.slice(0,3).find(ids => ids.includes("tmdb-movie-102"));
    assert.deepEqual(batches.slice(3), failures.map(() => missed));
    assert.equal(downloads.length,27);
    assert.deepEqual(feeds,["1"]);
    assert.equal(await panel.getByRole("button",{name:"Resume check"}).count(),0);
    // Losing one of two shared stills must never select the other edition.
    downloads.length = 0;
    interruption = "disconnect";
    await button("Popular");
    await panel.getByText(/The download stopped/).waitFor();
    assert.equal(downloads.length,27);
    interruption = "";
    await resume(sharedFile,"Checked 9 popular titles.");
    await panel.getByRole("heading",{name:"No clear match"}).waitFor();
    await button("Saved");
    await extra.waitFor();
    const first = groups.length;
    const query = panel.getByRole("textbox",{name:"Title to search"});
    await query.fill("Unconfirmed title");
    failExtra = true;
    await extra.click();
    await panel.getByText(/The download stopped/).waitFor();
    assert.equal(await query.inputValue(),"Unconfirmed title");
    failExtra = false;
    await resume("tmdb-tv-123-3-reference.jpg","QA Series",true);
    await panel.getByText("QA Series",{exact:true}).waitFor();
    assert.equal(groups.length,first);
    await button("Search another title");
    assert.equal(await extra.count(),0);
    await button("Saved");
    await extra.waitFor();
    await button("Clear screenshot");
    assert.equal(await extra.count(),0);
    await button("Close screenshot search");
    if (slow) {
      // A slow Popular lookup leaves just eight seconds of the 20-second
      // action. The outstanding rival must still be resumable at that point.
      await openFinder();
      downloads.length = 0;
      slowFeed = true;
      hold = sharedFile;
      const before = groups.length;
      await button("Popular");
      await panel.getByRole("heading",{name:"Check paused"}).waitFor({timeout:22500});
      slowFeed = false;
      assert.equal(downloads.length,27);
      await resume(sharedFile,"Checked 9 popular titles.");
      await panel.getByRole("heading",{name:"No clear match"}).waitFor();
      assert.equal(groups.length,before+3);
      assert.deepEqual(feeds,["1","1"]);
      await button("Close screenshot search");
    }
    await openFinder();
    sharedSource = true;
    interruption = "provider";
    downloads.length = 0;
    const choices = panel.getByRole("group",{name:"Titles sharing this image"});
    await button("Popular");
    await panel.getByText("6 of 9 titles checked for stills.").waitFor();
    await query.fill("Unconfirmed title");
    const beforeRetry = groups.length;
    interruption = "disconnect";
    await retryGallery.click();
    await panel.getByText(/The download stopped/).waitFor();
    assert.equal(groups.length,beforeRetry+1);
    assert.equal(await query.inputValue(),"Unconfirmed title");
    assert.equal(await choices.count(),0);
    interruption = "";
    await resume(sharedFile,"These titles share the same image. Choose one to check its details.");
    await choices.waitFor();
    assert.equal(await panel.locator(".ss-found").count(),0);
    assert.equal(await choices.getByRole("button").count(),3);
    await choices.getByRole("button",{name:/Candidate 3/}).waitFor();
    assert.equal(downloads.length,28);
    const beforeExtra = groups.length;
    await extra.click();
    await choices.waitFor();
    assert.equal(downloads.length,53); // 27 first, one retry, 25 additional.
    assert.equal(new Set(downloads).size,52);
    assert.deepEqual(downloads.filter(url => url.endsWith(sharedFile)),[frameUrl + sharedFile,frameUrl + sharedFile]);
    assert.equal(groups.length,beforeExtra);
    assert.equal(await query.inputValue(),"Unconfirmed title");
    for (const width of [320,390,768,1380]) {
      await p.setViewportSize({width,height:840});
      await noOverflow(p);
      assert(await choices.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    }
    await p.setViewportSize(engine === webkit ? {width:390,height:844} : {width:1380,height:930});
    const remake = choices.getByRole("button",{name:/QA Editions.*2020/});
    if (engine === webkit) await remake.tap();
    else await remake.press("Enter");
    await panel.locator(".ss-status").filter({hasText:"Catalogue result"}).waitFor();
    await panel.locator(".ss-title p").filter({hasText:"2020"}).waitFor();
    await button("QA Editions · Film 1980");
    await panel.locator(".ss-title p").filter({hasText:"1980"}).waitFor();
    assert.equal(groups.length,beforeExtra);
    await button("Clear screenshot");
    assert.equal(await choices.count(),0);
    await button("Close screenshot search");
    sharedSource = false;
    f.document = applyOperations(emptyLibrary(), [{type:"onboard",value:true},{type:"gaming",value:false}]);
    offline = true;
    await enter();
    assert.equal(await panel.getByRole("button",{name:"Saved",exact:true}).count(),0);
    await button("Popular");
    await panel.getByText(/Some titles couldn’t be checked/).waitFor();
    assert.deepEqual(feeds,slow ? ["1","1","1","0"] : ["1","1","0"]);
    assert(!groups.slice(-3).flat().includes("igdb-77"));
    assert.equal(f.writes,0);
    assert.deepEqual(errors, []); assert.deepEqual(requests, []);
    console.log(engine.name(), "PASS saved, popular, optional extra stills, shared edition choices, cross-pass ties, paging, disconnect, 503 retry, missing galleries, reset, Gaming, offline, zero writes and bounded requests");
  } catch (e) {
    console.error("State", (await p.locator("body").innerText()).slice(0,400),errors,requests);
    throw e;
  } finally { await browser.close(); }
}
(async()=>{ await test(chromium); if (process.env.SCENE_TEST_WEBKIT === "1") await test(webkit); })()
.catch(e=>{ console.error(e.message.slice(0,360), e.stack?.split("\n").slice(-4)); process.exitCode=1; });
