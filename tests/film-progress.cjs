// Run against an isolated local Worker with the compiled library fixtures.
/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium, webkit } = require(process.env.SCENE_PLAYWRIGHT_PATH || "playwright");
const { fixture, origin, noOverflow } = require("./mobile-flows.cjs");
const lib = name => require(path.resolve(process.argv[2], "lib", name + ".js"));
const { applyOperations, applyMutation, emptyLibrary, validateMutation, projectLibrary, titleKey } = lib("library-state");
const { filmSummary } = lib("film-progress");
const { libraryItems } = lib("scene-shelf");
const { matchReason } = lib("smart-collections");
const { importConflict } = lib("library-import");
const { goalCounts } = lib("entertainment-goals");
const { consentKey, policyVersion } = lib("privacy-consent");
const { activityStamp } = lib("activity-history");
/* eslint-enable @typescript-eslint/no-require-imports */

const film = lib("catalogue").titles.find(t => t.name === "The Grand Budapest Hotel");
const place = {minutes:68,note:"Private bookmark fixture"};
const op = {type:"film-place", title:film, place};
const stamp = activityStamp();
const batch = (id, ...operations) => ({id, ...stamp, operations});
const valid = change => validateMutation({revision:0, ...batch("fixture-1234567",change)});
assert(valid(op));
for (const bad of [-1,0,100,100.5,Infinity,"68",null])
  assert.equal(valid({...op,place:{minutes:bad}}),null);
assert.equal(valid({...op,title:{...film,kind:"series"}}),null);
assert.equal(valid({...op,place:{...place,note:"n".repeat(601)}}),null);
assert.equal(filmSummary(68,100),"Paused at 1h 08m · 32 min left");
assert.equal(filmSummary(68,null),"Paused at 1h 08m");
assert.equal(filmSummary(68,65),"Paused at 1h 08m");
const base = applyOperations(emptyLibrary(), [
  {type:"onboard", value:true},{type:"theme",value:"electric-yellow"},{type:"auto-availability",value:false},
  {type:"title",title:film,fields:{saved:true}},
]);
base.preferences.spoilerFree = true;
const paused = applyMutation(base,batch("place-1234567",op));
const shelf = doc => libraryItems(projectLibrary(doc));
const item = shelf(paused)[0];
assert.equal(item.group,"In progress");
assert.equal(shelf(paused).length,1);
assert.equal(JSON.stringify(item).includes(place.note),false);
assert(matchReason(item,{format:"movie",stage:"active"},[]));
assert.equal(importConflict(paused.entries[titleKey(film)],"watched"),"Film in progress");
const refreshed = applyOperations(paused,[{type:"refresh",title:{...film,runtime:null}}]);
assert.equal(shelf(refreshed)[0].subtitle,"Paused at 1h 08m");
assert.equal(shelf(applyOperations(paused,[{...op,place:null}]))[0].group,"Saved");
const finish = batch("finish-1234567",{type:"title",title:film,fields:{watched:true}});
const watched = applyMutation(paused,finish);
assert.equal(shelf(watched)[0].group,"Finished");
assert.equal(projectLibrary(watched).filmPlaces.length,0);
const goals = doc => goalCounts(projectLibrary(doc).history,Number(stamp.day.slice(0,4))).films;
assert.equal(goals(applyMutation(watched,finish)),1);
const undo = {...batch("undo-12345678",{type:"title",title:film,fields:{watched:false}},op),
  undoOf:finish.id,undoBase:paused.receipts.at(-1)};
const undone = applyMutation(watched,undo);
assert.equal(goals(undone),0);
assert.deepEqual(projectLibrary(undone).filmPlaces[0].place,place);
assert.equal(projectLibrary(applyMutation(watched,{...undo,undoBase:null})).filmPlaces.length,0);
console.log("PASS minute bounds, privacy, unknown runtime, import, shelf, goals and guarded Undo");

async function test(engine) {
  const browser = await engine.launch(engine === webkit ? {executablePath:webkit.executablePath()} :
    {executablePath:process.env.SCENE_CHROMIUM,args:["--no-sandbox","--disable-gpu"]});
  try {
    const f = await fixture(browser,true), p=f.page;
    const errors = [];
    f.document=base;
    p.setDefaultTimeout(13000);
    await p.setViewportSize(engine === webkit ? {width:390,height:844} : {width:1440,height:920});
    await p.addInitScript(([key, version]) => localStorage.setItem(key,
      JSON.stringify({version,savedAt:Date.now(),performance:false})),[consentKey,policyVersion]);
    p.on("pageerror",e=>errors.push(e.message));
    if (engine === webkit && origin.startsWith("http:")) await p.route(origin + "/",async r=>{
      const response=await r.fetch(),headers=response.headers();
      headers["content-security-policy"]=headers["content-security-policy"]?.replace(/upgrade-insecure-requests/g,"");
      await r.fulfill({response,headers});
    });
    await p.route("**/api/title/*",r=>r.fulfill({json:{title:film}}));
    const click = (scope,name)=>scope.getByRole("button",{name,exact:true}).first().click();
    const nav = name => click(p.locator("nav:visible"), name);
    const panel = p.locator(".film-place:visible").first();
    const modal = p.locator(".title-modal");
    const sync = async check => {
      for (let n=0;n<100 && !check(projectLibrary(f.document));n++) await p.waitForTimeout(70);
      assert(check(projectLibrary(f.document)),"Library did not sync");
    };
    await p.goto(origin);
    await p.locator("nav:visible").first().waitFor();
    await nav("Library");await click(p,"Saved");
    await p.locator(".scene-row").filter({hasText:film.name}).first().click();
    await click(p,"View title & options");
    await click(modal,"Save my place");
    await panel.getByLabel("Hours").fill("1");
    await panel.getByLabel("Minutes",{exact:true}).fill("60");
    await click(panel,"Save my place");await panel.getByRole("alert").waitFor();
    await panel.getByLabel("Minutes",{exact:true}).fill("08");
    await panel.getByLabel(/Private note/).fill(place.note);
    await click(panel,"Save my place");
    await panel.getByText("32 min left").waitFor();
    assert.equal(await panel.getByText(place.note).count(),0);
    await click(panel,"Reveal note");await panel.getByText(place.note).waitFor();
    await click(panel,"Hide note");
    await sync(l=>l.filmPlaces[0]?.place.note===place.note);
    await click(p,"Close dialog");
    await nav("Home");
    await p.getByText("Paused at 1h 08m · 32 min left").first().waitFor();
    await p.reload();
    await p.locator("nav:visible").first().waitFor();
    await nav("Library");
    await p.locator(".progress-info").filter({hasText:"32 min left"}).first().click();
    await click(panel,"Edit");
    await panel.getByLabel("Minutes",{exact:true}).fill("12");
    await click(panel,"Save my place");
    await panel.getByText("28 min left").waitFor();
    await sync(l=>l.filmPlaces[0]?.place.minutes===72 && l.filmPlaces[0].place.note===place.note);
    await click(p,"View title & options");
    await click(modal,"Mark as watched");
    await sync(l=>!l.filmPlaces.length && l.feedback.some(f=>f.watched));
    await click(modal.locator(".film-place"),"Undo");
    await sync(l=>l.filmPlaces[0]?.place.minutes===72);
    await panel.getByText("28 min left").waitFor();
    await click(panel,"Clear");await click(panel,"Clear my place");
    await sync(l=>!l.filmPlaces.length && l.saved.length===1);
    await noOverflow(p);assert.deepEqual(errors,[]);
    console.log(engine.name(),"PASS save, spoiler mode, Home, reload, edit, finish, Undo, clear");
  } finally {await browser.close();}
}
(async()=>{await test(chromium);if(process.env.SCENE_TEST_WEBKIT) await test(webkit);})()
.catch(e=>{console.error(e.message.slice(0,400),e.stack?.split("\n").slice(-4));process.exitCode=1;});
