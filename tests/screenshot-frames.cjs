// Compiled routes with mocked member and upstream providers. No live credentials.
/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const path = require("node:path");
const compiled = name => require(path.resolve(process.argv[2], name + ".js"));
const auth = compiled("lib/auth/server");
const { GET } = compiled("app/api/search/frames/route");
/* eslint-enable @typescript-eslint/no-require-imports */
async function test() {
  const query = params => GET(new Request("https://scene.invalid/api/search/frames?" + params));
  let calls = 0;
  const fetcher = globalThis.fetch, member = auth.requireSceneMember;
  const vars = ["TMDB_API_KEY", "IGDB_CLIENT_ID", "IGDB_CLIENT_SECRET"];
  const before = vars.map(key => process.env[key]);
  try {
    vars.forEach(key => { process.env[key] = "fixture"; });
    globalThis.fetch = async (url, options) => {
      calls++;
      const u = new URL(url);
      if (u.hostname === "id.twitch.tv") return Response.json({access_token:"test",expires_in:7200});
      if (u.hostname === "api.igdb.com") {
        assert.match(options.body, /where id = \(72\)/);
        return Response.json([{id:72,screenshots:[{image_id:"frame72"},{image_id:"../../x"}]},
          {id:42,screenshots:[{image_id:"unrequested"}]}]);
      }
      assert.equal(u.hostname, "api.themoviedb.org");
      const id = Number(u.pathname.split("/").pop());
      return Response.json({ id, adult:id === 11, images:{backdrops:[
        {file_path:"https://bad.invalid/f.jpg"}, {file_path:"/good.jpg"}, {file_path:"/bad/other.jpg"},
      ]} });
    };
    auth.requireSceneMember = async () => ({error: new Response(null,{status:401})});
    assert.equal((await query("id=igdb-72")).status, 401);
    auth.requireSceneMember = async () => ({error:null});
    for (const q of ["", "id=tmdb-x-10", "id=https://bad.invalid", "id=igdb-72&img=abc",
      "id=igdb-1&id=igdb-2&id=igdb-3&id=igdb-4"]) assert.equal((await query(q)).status,400);
    assert.equal(calls,0);
    const response = await query("id=tmdb-movie-10&id=tmdb-tv-11&id=igdb-72");
    assert.match(response.headers.get("cache-control"), /no-store/);
    assert.deepEqual(await response.json(), {frames:{
      "tmdb-movie-10":["https://image.tmdb.org/t/p/w300/good.jpg"],
      "tmdb-tv-11":[], "igdb-72":["https://images.igdb.com/igdb/image/upload/t_screenshot_med/frame72.jpg"],
    }});
    assert.equal(calls,4);
    console.log("PASS membership, request bounds, source filtering and provider thumbnail IDs");
  } finally {
    globalThis.fetch = fetcher;
    auth.requireSceneMember = member;
    vars.forEach((key,i) => { if (before[i] === undefined) delete process.env[key]; else process.env[key] = before[i]; });
  }
}
test().catch(e => { console.error(e); process.exitCode = 1; });
