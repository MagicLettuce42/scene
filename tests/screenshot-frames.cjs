// Compiled routes with mocked member and upstream providers. No live credentials.
/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const path = require("node:path");
const compiled = name => require(path.resolve(process.argv[2], name + ".js"));
const auth = compiled("lib/auth/server");
const { GET } = compiled("app/api/search/frames/route");
const popular = compiled("app/api/search/popular/route").GET;
/* eslint-enable @typescript-eslint/no-require-imports */
async function test() {
  const query = params => GET(new Request("https://scene.invalid/api/search/frames?" + params));
  const trending = q => popular(new Request("https://scene.invalid/api/search/popular?" + q));
  let calls = 0, gameFeeds = 0;
  const fetcher = globalThis.fetch, member = auth.requireSceneMember;
  const vars = ["TMDB_API_KEY", "IGDB_CLIENT_ID", "IGDB_CLIENT_SECRET"];
  const before = vars.map(key => process.env[key]);
  try {
    vars.forEach(key => { process.env[key] = "fixture"; });
    globalThis.fetch = async (url, options) => {
      calls++;
      const u = new URL(url);
      if (u.pathname.endsWith("/trending/all/week")) return Response.json({ results:[
        { id:12, media_type:"movie", title:"Film", genre_ids:[] },
        { id:13, media_type:"person", name:"Person" },
        { id:14, media_type:"tv", name:"Series", genre_ids:[] },
        { id:15, media_type:"movie", title:"Excluded", adult:true },
      ] });
      if (u.hostname === "id.twitch.tv") return Response.json({access_token:"test",expires_in:7200});
      if (u.hostname === "api.igdb.com") {
        if (options.body.includes("sort total_rating_count desc")) {
          gameFeeds++;
          return Response.json([{ id:89, slug:"fixture-game", name:"Fixture game", themes:[] },
            { id:91, slug:"excluded", name:"Excluded", themes:[42] }]);
        }
        if (options.body.includes("where id = (73)")) return new Response(null,{status:503});
        if (options.body.includes("where id = (74)")) return Response.json([]);
        assert.match(options.body, /where id = \(72\)/);
        return Response.json([{id:72,screenshots:[{image_id:"frame72"},{image_id:"../../x"},{image_id:"frame72"},
          ...Array.from({length:7},(_,i) => ({image_id:"shot"+i}))]},
          {id:42,screenshots:[{image_id:"unrequested"}]}]);
      }
      assert.equal(u.hostname, "api.themoviedb.org");
      const id = Number(u.pathname.split("/").pop());
      if (id === 99) return new Response(null,{status:503});
      return Response.json({ id, adult:id === 11, images:{backdrops:[
        {file_path:"https://bad.invalid/f.jpg"}, {file_path:"/good.jpg"}, {file_path:"/bad/other.jpg"}, {file_path:"/good.jpg"},
        ...Array.from({length:7},(_,i) => ({file_path:"/pic"+i+".jpg"})),
      ]} });
    };
    auth.requireSceneMember = async () => ({error: new Response(null,{status:401})});
    assert.equal((await query("id=igdb-72")).status, 401);
    assert.equal((await trending("gaming=1")).status, 401);
    auth.requireSceneMember = async () => ({error:null});
    for (const q of ["", "gaming=2", "gaming=0&gaming=1", "gaming=1&image=test"])
      assert.equal((await trending(q)).status,400);
    for (const q of ["", "id=tmdb-x-10", "id=https://bad.invalid", "id=igdb-72&img=abc",
      "id=igdb-1&id=igdb-2&id=igdb-3&id=igdb-4"]) assert.equal((await query(q)).status,400);
    assert.equal(calls,0);
    const response = await query("id=tmdb-movie-10&id=tmdb-tv-11&id=igdb-72");
    assert.match(response.headers.get("cache-control"), /no-store/);
    assert.deepEqual(await response.json(), {frames:{
      "tmdb-movie-10":["https://image.tmdb.org/t/p/w300/good.jpg",
        ...Array.from({length:5},(_,i) => "https://image.tmdb.org/t/p/w300/pic"+i+".jpg")],
      "tmdb-tv-11":[], "igdb-72":["https://images.igdb.com/igdb/image/upload/t_screenshot_med/frame72.jpg",
        ...Array.from({length:5},(_,i) => "https://images.igdb.com/igdb/image/upload/t_screenshot_med/shot"+i+".jpg")],
    }});
    assert.equal(calls,4);
    // Outages must be distinguishable from a successful empty gallery.
    for (const failed of ["tmdb-tv-99","igdb-73"]) {
      const batch = await (await query("id=tmdb-movie-10&id=" + failed)).json();
      assert.equal(batch.incomplete,true);
      assert.equal(batch.frames["tmdb-movie-10"].length,6);
      assert.deepEqual(batch.frames[failed],[]);
    }
    assert.deepEqual(await (await query("id=igdb-74")).json(),{frames:{"igdb-74":[]}});

    const screen = await trending("gaming=0&region=GB");
    assert.match(screen.headers.get("cache-control"), /no-store/);
    const picks = await screen.json();
    assert.deepEqual(picks.titles.map(t => t.id), ["tmdb-movie-12","tmdb-tv-14"]);
    assert.deepEqual(picks.games, []);
    assert.equal(gameFeeds,0);
    const all = await (await trending("gaming=1&region=GB")).json();
    assert.deepEqual(all.games.map(g => g.id), ["igdb-89"]);
    assert.equal(gameFeeds,1);
    console.log("PASS member access, request bounds, provider filtering, thumbnail IDs and popular titles with Gaming on/off");
  } finally {
    globalThis.fetch = fetcher;
    auth.requireSceneMember = member;
    vars.forEach((key,i) => { if (before[i] === undefined) delete process.env[key]; else process.env[key] = before[i]; });
  }
}
test().catch(e => { console.error(e); process.exitCode = 1; });
