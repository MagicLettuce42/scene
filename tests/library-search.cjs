// Run with the compiled modules and local Worker. All requests use isolated fixtures.
/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium, webkit } = require(process.env.SCENE_PLAYWRIGHT_PATH || "playwright");
const { fixture, origin, noOverflow } = require("./mobile-flows.cjs");
const lib = name => require(path.resolve(process.argv[2], "lib", name + ".js"));
/* eslint-enable @typescript-eslint/no-require-imports */
const { applyOperations, emptyLibrary, projectLibrary, validateMutation } = lib("library-state");
const { consentKey, policyVersion } = lib("privacy-consent");
const { titles } = lib("catalogue");
const { libraryIndex, findLibrary } = lib("library-search");
const { libraryItems } = lib("scene-shelf");
const dune = titles.find(t => t.name === "Dune");
const old = { ...dune, id: "film-1984", year: 1984, poster: null };
const other = Array.from({length:23}, (_, i) => ({...dune, id: "film-fixture-" + i, name: "Example " + i, year: 2000 + i, poster:null}));
const catalogue = [old, ...other, dune];
const manga = { id: "kitsu-112", name: "Étoile", slug: "etoile", poster: null, startDate: "2019-02-03",
  summary: "", volumes: 7, chapters: 63, publication: "Finished" };
const base = applyOperations(emptyLibrary(), [
  { type:"onboard", value:true }, { type:"auto-availability", value:false },
  { type:"theme", value:"electric-yellow" }, { type:"gaming", value:true },
  { type:"title", title:titles.find(t=>t.name==="The Bear"), fields:{watched:true} },
  { type:"film-place", title:titles.find(t=>t.name==="Interstellar"), place:{minutes:44,note:"Private checkpoint"} },
  { type:"game-status",id:"astro-bot",value:"playing" },
  { type:"manga-progress",manga,fields:{status:"reading",chapters:1,volumes:0} },
]);
const withFilms = applyOperations(base, [dune,old].map(title=>({type:"title",title,fields:{saved:true}})));
const index = libraryIndex(libraryItems(projectLibrary(withFilms)));
const find = (q, f="all", s="All statuses") => findLibrary(index,q,f,s);
assert.equal(find("DUNE").length,2);
assert.equal(find("1984 dune")[0].title.year,1984);
assert.equal(find("etoile", "manga")[0].name,"Étoile");
assert.equal(find("astro","game","Saved").length,0);
assert.equal(find("astro","game","In progress").length,1);
assert.equal(find("private checkpoint").length,0);
const noGames = projectLibrary(applyOperations(withFilms,[{type:"gaming",value:false}]));
assert(!libraryItems(noGames).some(i=>i.format==="game"));
console.log("PASS four formats, remakes, accent matching, gaming off, status and note privacy");

async function run(engine) {
  const browser=await engine.launch(engine===webkit ? {executablePath:webkit.executablePath()} :
    {executablePath:process.env.SCENE_CHROMIUM,args:["--disable-gpu","--no-sandbox"]});
  try {
    const f=await fixture(browser,true),p=f.page,errors=[];
    f.document=base;
    p.on("pageerror",e=>errors.push(e.message));
    await p.setViewportSize(engine===webkit ? {width:390,height:844} : {width:1280,height:900});
    p.setDefaultTimeout(12000);
    await p.addInitScript(([key,version])=>localStorage.setItem(key,JSON.stringify({version,savedAt:Date.now(),performance:false})),[consentKey,policyVersion]);
    if(engine===webkit && origin.startsWith("http:")) await p.route(origin+"/",async r=>{
      const response=await r.fetch(),headers=response.headers();
      headers["content-security-policy"]=headers["content-security-policy"]?.replace(/upgrade-insecure-requests/g,"");
      await r.fulfill({response,headers});
    });
    let searches=0,writes=0;
    await p.route("**/api/search?*", r=>{
      searches++;
      const params=new URL(r.request().url()).searchParams;
      if (params.get("import")!=="1" || r.request().url().includes("confidential")) errors.push("Unexpected query");
      return r.fulfill({json:{titles:catalogue.filter(t=>t.name===params.get("q"))}});
    });
    await p.route("**/api/library",r=>{
      if(r.request().method()==="POST"){
        const batch=r.request().postDataJSON();
        if(!validateMutation(batch)) errors.push("Invalid mutation");
        if(batch.operations.some(op=>op.import)) writes++;
      }
      return r.fallback();
    });
    await p.route("**/api/title/*",r=>r.fulfill({json:{title:old}}));
    const press=(root,name)=>root.getByRole("button",{name,exact:true}).first().click();
    const panel=p.locator("#settings-import");
    await p.goto(origin);
    await p.locator(".header-actions .daylight-settings:visible,.header-actions .account-profile-link:visible").first().click();
    const back=p.locator(".account-back:visible");
    await p.locator(".account-menu").waitFor();
    if(await back.count())await back.click();
    await p.locator("#settings-import-link").click();
    const csv=["Name,Year,Letterboxd URI,Review","Missing title,,x,confidential",
      ...catalogue.map((t,i)=>[t.name,t.year,String(i),"confidential"].join(","))].join("\n");
    await panel.locator("input[type=file]").setInputFiles({name:"watchlist.csv",mimeType:"text/csv",buffer:Buffer.from(csv)});
    await press(panel,"Find matches");await press(panel,"Import 24 titles");
    await press(panel,"Continue with next titles");await press(panel,"Find matches");await press(panel,"Import 1 title");
    await press(panel,"View imported titles");
    await panel.getByText("25 titles",{exact:true}).waitFor();
    await panel.getByLabel("Search imported titles").fill("Dune 1984");
    await panel.locator(".lf-result button").click();
    await panel.locator(".lf-detail").getByText(/1984/).waitFor();
    await press(panel,"Back");await press(panel,"Review 1 unmatched title");
    await panel.getByText("Missing title",{exact:true}).waitFor();
    await press(panel,"Find matches");
    await press(panel,"Return to import summary");
    await panel.getByText("25 titles imported",{exact:true}).waitFor();
    await panel.getByRole("button",{name:"Review 1 unmatched title"}).waitFor();
    assert.equal(searches,27);assert.equal(writes,2);
    await press(p,"Close dialog");await press(p.locator("nav:visible"),"Library");
    const root=p.locator(".library-panel .lib-find");
    const field=root.getByLabel("Search your library");
    await field.fill("Dune");await root.getByText("2 titles",{exact:true}).waitFor();
    await press(root,"Films");await root.getByLabel("Library status").selectOption("Saved");
    for(const width of [320,390,768,1280,390]){
      await p.setViewportSize({width,height:780});await noOverflow(p);
      assert(await root.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    }
    await press(root,"Clear search");await press(root,"Show 1 more");
    const row=root.locator(".lf-result button").filter({hasText:"1984"});
    await row.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
    const before=await p.evaluate(()=>scrollY);
    assert(before > 100);
    await row.click();await p.locator(".title-modal:visible").getByText(/1984/).filter({visible:true}).first().waitFor();
    await press(p,"Close dialog");await p.waitForTimeout(300);
    assert(Math.abs(await p.evaluate(()=>scrollY)-before)<5);
    assert.equal(await root.getByLabel("Library status").inputValue(),"Saved");
    assert.equal(await root.locator(".lf-filters [aria-pressed=true]").innerText(),"Films");
    await field.fill("private checkpoint");await press(root,"Clear search and filters");
    await field.fill("etoile");await root.getByText("Étoile").first().waitFor();
    await press(root,"Done");assert.equal(searches,27);
    assert(!(await p.evaluate(()=>JSON.stringify(localStorage))).includes("confidential"));
    assert.deepEqual(errors,[]);
    console.log("PASS",engine.name(),"26 rows across batches, retry, private search, filters, details, scroll and return");
  }finally{await browser.close()}
}
(async()=>{await run(chromium);if(process.env.SCENE_TEST_WEBKIT)await run(webkit)})()
  .catch(e=>{console.error(e.message.slice(0,480),e.stack?.split("\n").slice(-4));process.exitCode=1});
