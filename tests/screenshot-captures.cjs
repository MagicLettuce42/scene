// Optional local capture checks. See ROADMAP.md for inputs and credits.
// Compare transformations of the same source against a thumbnail, then
// remove its entire title and simulate a second edition sharing its still.
/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium, webkit } = require(process.env.SCENE_PLAYWRIGHT_PATH || "playwright");
const compiled = name => path.resolve(process.argv[2], "lib", name + ".js");
const { hasDetail } = require(compiled("screenshot-compare"));
/* eslint-enable @typescript-eslint/no-require-imports */

const files = [
  ["tv", "sts-119", "tv/0.jpg"],
  ["tv", "press-conference", "tv/1.jpg"],
  ["gameplay", "supertuxkart", "games/0.png"],
  ["gameplay", "0ad", "games/1.jpg"],
  ["gameplay", "supertuxkart", "games/2.jpg"],
  ["covers", "original", "public/games/resident-evil-4-2005.jpg"],
  ["covers", "remake", "public/games/resident-evil-4.jpg"],
];

async function run(engine) {
  const mobile = engine === webkit;
  const browser = await engine.launch(mobile ? { executablePath: webkit.executablePath() } :
    { executablePath:process.env.SCENE_CHROMIUM, args:["--no-sandbox","--disable-gpu"] });
  try {
    const page = await browser.newPage(mobile ? { viewport:{width:390,height:844}, isMobile:true, hasTouch:true } : {});
    await page.addScriptTag({content:"window.exports = {};\n" + fs.readFileSync(compiled("screenshot-match"),"utf8")});
    const assets = files.map(([category,id,src]) => {
      const file = src.startsWith("public/") ? src : path.resolve(process.argv[3],src);
      const mime = file.endsWith(".png") ? "png" : "jpeg";
      return { category,id,src,data:"data:image/" + mime + ";base64," + fs.readFileSync(file).toString("base64") };
    });
    const { scores, times, controls, grids } = await page.evaluate(async inputs => {
      const { readFrame, compareFrames } = window.exports;
      const refs = [], shots = [], times = [];
      const scores = {}, controls = { absent:0, tied:0 };
      for (const {category,id,src,data} of inputs) {
        const image = new Image();
        image.src = data;
        await image.decode();
        const render = (width, style) => {
          const canvas = document.createElement("canvas");
          const height = Math.round(width * image.height / image.width);
          const x = style === "side" ? Math.round(width * .115) : 0;
          const y = style === "letterbox" ? Math.round(height * .135) : 0;
          canvas.width = width + 2 * x;
          canvas.height = height + 2 * y;
          const ctx = canvas.getContext("2d");
          ctx.fillRect(0,0,canvas.width,canvas.height);
          const zoom = style === "crop" ? .06 : 0;
          ctx.drawImage(image,x-width*zoom,y-height*zoom,width*(1+2*zoom),height*(1+2*zoom));
          return canvas.toDataURL("image/jpeg",.76);
        };
        refs.push({id,src,grid:(await readFrame(render(300))).grid});
        for (const style of ["resized","side","letterbox","crop"])
          shots.push({category,id,src:render(560,style)});
      }
      for (const {category,id,src} of shots) {
        const score = scores[category] ??= {correct:0, missed:0, wrong:0};
        const start = performance.now();
        const { grid } = await readFrame(src);
        const hit = compareFrames(grid, refs);
        times.push(performance.now() - start);
        if (!hit) score.missed++;
        else if (hit.id === id) score.correct++;
        else score.wrong++;
        if (!compareFrames(grid,refs.filter(r => r.id !== id))) controls.absent++;
        const copies = refs.filter(r => r.id === id).map(r => ({...r,id:"duplicate"}));
        if (!compareFrames(grid,[...refs,...copies])) controls.tied++;
      }
      return {scores,times,controls,grids:refs.map(r => Array.from(r.grid))};
    },assets);
    times.sort((a,b) => a-b);
    const percentile = p => times[Math.ceil(times.length*p)-1];
    console.log(engine.name(), scores, controls, "local decode + match ms, median / p95", percentile(.5), percentile(.95));
    assert(grids.every(g => hasDetail(Uint8Array.from(g))));
    for (const score of Object.values(scores)) {
      assert.equal(score.wrong,0);
      assert.equal(score.missed,0);
    }
    assert.equal(controls.absent,times.length);
    assert.equal(controls.tied,times.length);
  } finally { await browser.close(); }
}
(async () => {
  await run(chromium);
  if (process.env.SCENE_TEST_WEBKIT === "1") await run(webkit);
})().catch(e => { console.error(e); process.exitCode = 1; });
