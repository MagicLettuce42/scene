// Offline evaluation on two similar NASA TV launches and open gameplay.
// See ROADMAP.md for the media credits and frame extraction commands.
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { chromium, webkit } = require(process.env.SCENE_PLAYWRIGHT_PATH || "playwright");
const compiled = name => path.resolve(process.argv[2], "lib", name + ".js");
const { artworkIndex, compareFrames } = require(compiled("screenshot-match"));
const { hasDetail } = require(compiled("screenshot-compare"));
/* eslint-enable @typescript-eslint/no-require-imports */

// The same 90 seconds per clip, sampled at 2 fps. Start with three
// references 30 seconds apart, then add three from the intervening gaps.
const clips = ["sts114","sts115","anarch"];
const centres = [15,75,135,45,105,165];
const offsets = [1,6,13];

async function run(engine) {
  const mobile = engine === webkit;
  const browser = await engine.launch(mobile ? { executablePath: webkit.executablePath() } :
    { executablePath: process.env.SCENE_CHROMIUM, args:["--no-sandbox","--disable-gpu"] });
  try {
    const page = await browser.newPage(mobile ? {viewport:{width:390,height:844},isMobile:true,hasTouch:true} : {});
    await page.addScriptTag({content:"window.exports = {};\n" + fs.readFileSync(compiled("screenshot-match"),"utf8")});
    async function sample(id, n) {
      const src = id + "/" + String(n).padStart(3,"0") + ".jpg";
      const file = fs.readFileSync(path.resolve(process.argv[3],src));
      const data = await page.evaluate(async url =>
        [...(await window.exports.readFrame(url)).grid], "data:image/jpeg;base64," + file.toString("base64"));
      return {id,src,grid:Uint8Array.from(data)};
    }
    const index = await artworkIndex();
    const first = Array.from(new Map(index.map(r => [r.id,r])).values()).slice(0,6);
    const extra = [];
    for (const id of clips) {
      for (const [i,n] of centres.entries()) {
        const ref = await sample(id,n);
        if (hasDetail(ref.grid)) (i < 3 ? first : extra).push(ref);
      }
    }
    const all = [...first,...extra];
    const shots = new Set();
    const scores = {};
    for (const id of clips) {
      const without = rows => rows.filter(r => r.id !== id);
      const others = without(first), expanded = without(all);
      for (const delta of offsets) {
        const key = id + " " + (delta / 2) + "s";
        const score = scores[key] = {first:0, extra:0, miss:0, wrong:0, falseWhenAbsent:0, lowDetail:0};
        for (const centre of centres) {
          for (const n of [centre-delta,centre+delta]) {
            const row = await sample(id,n);
            assert(!centres.includes(n) && !shots.has(row.src));
            shots.add(row.src);
            if (!hasDetail(row.grid)) { score.lowDetail++; score.miss++; continue; }
            const match = refs => compareFrames(row.grid,refs);
            const local = match(index);
            const candidate = local || match(first);
            const hit = candidate || match(all);
            const absent = local || match(others) || match(expanded);
            if (!hit) score.miss++;
            else if (hit.id !== id) { score.wrong++; console.error("Wrong",row.src,hit.id,hit.src); }
            else if (candidate) score.first++;
            else score.extra++;
            if (absent) { score.falseWhenAbsent++; console.error("Absent",row.src,absent.id,absent.src); }
          }
        }
      }
    }
    console.log(engine.name(), "references", first.length, extra.length);
    console.table(scores);
    assert.equal(shots.size,108);
    const totals = Object.values(scores);
    for (const score of totals) {
      assert.equal(score.wrong,0);
      assert.equal(score.falseWhenAbsent,0);
      assert.equal(score.first + score.extra + score.miss,12);
    }
    const firstHits = totals.reduce((n,s) => n + s.first,0);
    const recovered = totals.reduce((n,s) => n + s.extra,0);
    assert(firstHits >= 28 && firstHits + recovered >= 47, "Check for lost matches");
  } finally { await browser.close(); }
}
(async () => {
  await run(chromium);
  if (process.env.SCENE_TEST_WEBKIT === "1") await run(webkit);
})().catch(e => {console.error(e);process.exitCode = 1;});
