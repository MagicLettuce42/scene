// Run against a local Worker with compiled fixtures. Outside requests and account writes are mocked.
/* eslint-disable @typescript-eslint/no-require-imports -- Load the supplied CommonJS build. */
const assert = require("node:assert/strict");
const path = require("node:path");
const {chromium, webkit} = require(process.env.SCENE_PLAYWRIGHT_PATH || "playwright");
const {fixture, origin, noOverflow} = require("./mobile-flows.cjs");
const lib = name => require(path.resolve(process.argv[2], "lib", name + ".js"));
/* eslint-enable @typescript-eslint/no-require-imports */
const {defaultHome, resolveHome, validHomePatch} = lib("home-preferences");
const {emptyLibrary, applyOperations, projectLibrary, validateMutation} = lib("library-state");
const {gameShelf, mangaShelf} = lib("similar-picks");
const {consentKey, policyVersion} = lib("privacy-consent");
const {cleanManga} = lib("manga-state");
const {searchManga} = lib("manga-source");
const gameStatus = {"baldurs-gate-3":"finished","ghost-of-tsushima":"finished","astro-bot":"finished"};
const picks = (options = {}) => gameShelf(options.enabled ?? true, options.platforms || ["ps5"],
  options.games || gameStatus, options.details || {}, options.dismissed || [], options.personal ?? true);
assert.equal(resolveHome({}).similarPicks, false);
assert(!validHomePatch({similarPicks:"yes"}));
assert.deepEqual(picks({enabled:false}), {general:[],matches:[]});
assert.equal(picks({personal:false}).matches.length, 0);
assert.equal(picks({games:{"astro-bot":"playing"}}).matches.length, 0);
assert.equal(picks({platforms:["switch"]}).matches.length, 0);
const first = picks().matches;
assert.equal(first.length, 3);
assert.equal(new Set(first.map(p=>p.source)).size, 3);
assert(first.every(p=>p.reason === p.item.genre + " on PS5" && p.item.released && !gameStatus[p.item.id]));
const other = {id:"igdb-7",name:"ELDEN RING™ Deluxe Edition",genre:"Role-playing (RPG)",platforms:["ps5"]};
const mixed = picks({games:{"igdb-7":"finished","demons-souls":"playing","cyberpunk-2077":"later"},details:{"igdb-7":other}});
assert(mixed.matches.length);
assert(!mixed.matches.some(p=>["elden-ring","demons-souls","cyberpunk-2077"].includes(p.item.id)));
assert(!picks({platforms:["pc"],games:{"resident-evil-4-2005":"finished"}}).matches.some(p=>p.item.id==="resident-evil-4"));
const book = (id, genres) => cleanManga({id:"kitsu-"+id,name:"Book "+id,slug:"book-"+id,genres});
const seed = book(1,["Comedy","Fantasy","Not a genre","Fantasy"]);
assert.deepEqual(seed.genres,["Comedy","Fantasy"]);
const suggestions = [seed,book(2,["Fantasy"]),book(3,seed.genres),book(4,seed.genres),book(5)];
const manga = {[seed.id]:{manga:seed,progress:{status:"completed",chapters:10,volumes:1}}};
assert.deepEqual(mangaShelf(suggestions,manga,["manga:kitsu-4"],true).matches.map(p=>p.item.id),["kitsu-3"]);
assert.equal(mangaShelf(suggestions.slice(1),{[seed.id]:{...manga[seed.id],manga:book(1)}},[],true).matches.length,0);
assert.equal(mangaShelf(suggestions,manga,[],false).matches.length,0);
const change = (key, value=true) => ({type:"dismiss-pick",key,value});
const valid = op => validateMutation({id:"fixture-pick-01",revision:0,operations:[op]});
for (const op of [change("game:no-such-id"),change("manga:kitsu-0"),change("__proto__"),change(first[0].key,1)]) assert(!valid(op));
assert(valid(change(first[0].key)));
const dismissed = applyOperations(emptyLibrary(),[change(first[0].key),change(first[0].key),change("manga:kitsu-4")]);
const after = projectLibrary(JSON.parse(JSON.stringify(dismissed))).dismissedPicks;
assert.deepEqual(after,[first[0].key,"manga:kitsu-4"]);
assert(!picks({dismissed:after}).matches.some(p=>p.key===first[0].key));
assert.deepEqual(projectLibrary(applyOperations(dismissed,[change(first[0].key,false)])).dismissedPicks,["manga:kitsu-4"]);
assert.deepEqual(projectLibrary(emptyLibrary()).dismissedPicks,[]);
console.log("PASS opt-in, Gaming off, platforms, genres, saved editions, account isolation, undo and missing categories");

async function provider() {
  const previous = global.fetch;
  const data = [{id:"88",type:"manga",attributes:{slug:"fixture",canonicalTitle:"Fixture"},
    relationships:{categories:{data:[1,2,3].map(i=>({type:"categories",id:String(i)}))}}}];
  const included = ["science-fiction","action","unrecognised"].map((slug,i)=>({id:String(i+1),type:"categories",attributes:{slug}}));
  try {
    global.fetch = async url => {
      const params = new URL(url).searchParams;
      if (params.has("include") && params.has("filter[text]")) return new Response("",{status:422});
      return Response.json({data, ...(params.has("include") ? {included} : {})});
    };
    assert.deepEqual((await searchManga("")).manga[0].genres,["Action","Science fiction"]);
    assert.equal((await searchManga("fixture")).manga[0].genres,undefined);
    console.log("PASS category join and ordinary search fallback");
  } finally {global.fetch = previous;}
}

async function run(engine) {
  const browser = await engine.launch(engine === webkit
    ? {executablePath:webkit.executablePath()} : {executablePath:process.env.SCENE_CHROMIUM,args:["--no-sandbox","--disable-gpu"]});
  try {
    const f=await fixture(browser,true), p=f.page, errors=[];
    const home=defaultHome();
    home.sections=["games","manga",...home.sections.filter(k=>!["games","manga"].includes(k))];
    home.hidden=home.sections.slice(2);
    home.similarPicks=true;
    f.document=applyOperations(emptyLibrary(),[
      {type:"onboard",value:true},{type:"theme",value:"electric-yellow"},{type:"gaming",value:true},
      {type:"service",key:"netflix",value:true},{type:"game-platform",key:"ps5",value:true},
      ...Object.keys(gameStatus).map(id=>({type:"game-status",id,value:"finished"})),
      {type:"manga-progress",manga:seed,fields:manga[seed.id].progress},{type:"home",fields:home}
    ]);
    p.on("pageerror",e=>errors.push(e.message));
    await p.addInitScript(([key,version])=>localStorage.setItem(key,JSON.stringify({version,savedAt:Date.now(),performance:false})),[consentKey,policyVersion]);
    if(engine===webkit && origin.startsWith("http:")) await p.route(origin+"/",async r=>{
      const response=await r.fetch(),headers=response.headers();
      headers["content-security-policy"]=headers["content-security-policy"]?.replace(/upgrade-insecure-requests/g,"");
      await r.fulfill({response,headers});
    });
    await p.route("**/api/manga*",r=>{
      if(new URL(r.request().url()).search) errors.push("Library details sent to catalogue");
      return r.fulfill({json:{manga:suggestions}});
    });
    await p.route("**/api/library", r=>{
      if(r.request().method()==="POST" && !validateMutation(r.request().postDataJSON())) errors.push("Invalid mutation");
      return r.fallback();
    });
    const games=p.locator('.sp-shelf[aria-label="Games for you"]'), books=p.locator('.sp-shelf[aria-label="Manga picks"]');
    const button=(root,name)=>root.getByRole("button",{name,exact:true}).first();
    const send=async (node,type)=>{
      const sent=p.waitForResponse(r=>r.url()===origin+"/api/library" && r.request().method()==="POST" &&
        r.request().postDataJSON().operations.some(op=>op.type===type));
      await node.click();assert((await sent).ok());
    };
    await p.goto(origin);
    await games.locator(".sp-card").first().waitFor();
    await books.locator(".sp-card").first().waitFor();
    for(const width of [320,390,768,1440]) {
      await p.setViewportSize({width,height:844});await noOverflow(p);
      assert(await games.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      assert(await p.locator(".sp-actions button").evaluateAll(nodes=>nodes.every(n=>n.offsetHeight>=44)));
    }
    if(engine===webkit)await p.setViewportSize({width:390,height:844});
    const title=first[0].item.name;
    await games.locator(".sp-detail").first().click();
    const dialog=p.locator("dialog[open]").last();
    await dialog.getByText(title,{exact:true}).filter({visible:true}).first().waitFor();
    await p.keyboard.press("Escape");await dialog.waitFor({state:"hidden"});
    await send(button(games,"Dismiss "+title),"dismiss-pick");
    await send(button(games,"Undo"),"dismiss-pick");
    await send(button(games,"Dismiss "+title),"dismiss-pick");
    await p.reload();await games.locator(".sp-card").first().waitFor();
    assert.equal(await button(games,"Dismiss "+title).count(),0);
    await send(games.locator(".sp-save").first(),"game-status");
    assert(Object.values(f.document.games).includes("later"));
    await send(button(books,"Add Book 3 to Want to read"),"manga-progress");
    assert.equal(f.document.manga["kitsu-3"].progress.status,"planned");
    await send(button(books,"Dismiss Book 4"),"dismiss-pick");
    await books.locator(".manga-shelf-card").first().waitFor();
    assert.equal(await books.locator(".sp-card").count(),0);
    await send(button(books,"Undo"),"dismiss-pick");
    await books.locator(".sp-card").first().waitFor();
    await p.locator(".header-actions .daylight-settings:visible,.header-actions .account-profile-link:visible").first().click();
    await p.locator(".account-menu").waitFor();
    const back=p.locator(".account-back:visible");
    if(await back.count()) await back.click();
    await p.locator("#settings-appearance-link").click();
    await send(p.getByRole("checkbox",{name:/More like this/}),"home");
    await p.reload();await games.locator(".game-search-card").first().waitFor();
    assert.equal(await p.locator(".sp-card").count(),0);
    f.document=applyOperations(f.document,[{type:"gaming",value:false},{type:"home",fields:{similarPicks:true}}]);
    await p.reload();await books.locator(".sp-card").first().waitFor();
    assert.equal(await games.count(),0);
    assert.deepEqual(errors,[]);
    console.log("PASS",engine.name(),"four widths, details, dismiss, undo, reload, save, general fallback, settings and Gaming off");
  } finally {await browser.close();}
}
(async()=>{await provider();await run(chromium);if(process.env.SCENE_TEST_WEBKIT)await run(webkit)})()
  .catch(e=>{console.error(e);process.exitCode=1});
