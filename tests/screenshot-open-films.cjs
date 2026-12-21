// Optional offline evaluation using two Blender Foundation trailers (CC BY 3.0).
// See ROADMAP.md for sources, frame extraction and the two directory arguments.
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { chromium, webkit } = require(process.env.SCENE_PLAYWRIGHT_PATH || "playwright");
const compiled = name => path.resolve(process.argv[2], "lib", name + ".js");
const { artworkIndex, compareFrames } = require(compiled("screenshot-match"));
const { hasDetail } = require(compiled("screenshot-compare"));
/* eslint-enable @typescript-eslint/no-require-imports */

// Half-second indices. No test frame is used as a reference.
const films = [
  { id:"bunny", refs:[10,19,30], nearby:[9,11,18,20,27,31], different:[38,40,42,44,50,52] },
  { id:"sintel", refs:[12,39,74], nearby:[11,13,38,40,73,75], different:[16,26,29,46,55,68] },
];
async function test(engine) {
  const browser = await engine.launch(engine === webkit ? { executablePath: webkit.executablePath() } :
    { executablePath: process.env.SCENE_CHROMIUM, args:["--no-sandbox", "--disable-gpu"] });
  try {
    const page = await browser.newPage();
    await page.addScriptTag({ content:"window.exports = {};\n" + fs.readFileSync(compiled("screenshot-match"),"utf8") });
    async function sample(id, n) {
      const src = id + "/" + String(n).padStart(3,"0") + ".jpg";
      const bytes = fs.readFileSync(path.resolve(process.argv[3], src));
      const grid = await page.evaluate(async data =>
        Array.from((await window.exports.readFrame("data:image/jpeg;base64," + data)).grid), bytes.toString("base64"));
      return { id, src, grid:Uint8Array.from(grid) };
    }
    const index = await artworkIndex();
    const refs = Array.from(new Map(index.map(r => [r.id, r])).values()).slice(0, 7);
    for (const film of films) {
      for (const n of film.refs) {
        const row = await sample(film.id,n);
        if (hasDetail(row.grid)) refs.push(row);
      }
    }
    const score = { nearby:0, different:0, missed:0, wrong:0, absent:0, tied:0 };
    for (const film of films) {
      const others = refs.filter(row => row.id !== film.id);
      for (const category of ["nearby","different"]) {
        for (const n of film[category]) {
          const row = await sample(film.id, n);
          assert(!refs.some(r => r.src === row.src));
          const match = candidates => hasDetail(row.grid) && compareFrames(row.grid, candidates);
          const hit = match(index) || match(refs);
          if (!hit) score.missed++;
          else if (hit.id === film.id) score[category]++;
          else { console.error(row.src, "wrong", hit.id); score.wrong++; }
          if (!match(others)) score.absent++;
          else console.error(row.src,"false positive when absent",match(others).id);
          // Simulate two editions sharing a still. Never select one arbitrarily.
          if (!match([row, { ...row, id:"other" }])) score.tied++;
        }
      }
    }
    console.log(engine.name(), score);
    assert.equal(score.wrong,0);
    assert.equal(score.absent,24);
    assert.equal(score.tied,24);
    assert(score.nearby >= 10);
    assert(!hasDetail(new Uint8Array(720).fill(8)));
  } finally { await browser.close(); }
}
(async () => {
  await test(chromium);
  if (process.env.SCENE_TEST_WEBKIT) await test(webkit);
})().catch(e => { console.error(e); process.exitCode = 1; });
