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

// Half-second indices. No test frame is used as a reference. Pick three
// extras by successively filling the largest time gaps between the original
// references and trailer boundaries, excluding low-detail and test frames.
const films = [
  { id:"bunny", refs:[10,19,30], more:[47,39,55], nearby:[9,11,18,20,27,31], different:[38,40,42,44,50,52] },
  { id:"sintel", refs:[12,39,74], more:[57,88,25], nearby:[11,13,38,40,73,75], different:[16,26,29,46,55,68] },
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
    const expanded = [];
    for (const film of films) {
      for (const n of [...film.refs, ...film.more]) {
        const row = await sample(film.id,n);
        if (hasDetail(row.grid)) (film.more.includes(n) ? expanded : refs).push(row);
      }
    }
    const all = [...refs, ...expanded];
    assert.equal(expanded.length,6);
    const score = { recovered:0, nearby:0, different:0, missed:0, wrong:0, absent:0, tied:0 };
    const remaining = { lowDetail:0, checked:0, first:0, combined:0, wrong:0, falseWhenAbsent:0 };
    for (const film of films) {
      const originalOthers = refs.filter(row => row.id !== film.id);
      const others = all.filter(row => row.id !== film.id);
      for (const category of ["nearby","different"]) {
        for (const n of film[category]) {
          const row = await sample(film.id, n);
          assert(!all.some(r => r.src === row.src));
          const match = candidates => hasDetail(row.grid) && compareFrames(row.grid, candidates);
          const first = match(index) || match(refs);
          const hit = first || match(all);
          if (!first && hit?.id === film.id && category === "different") score.recovered++;
          if (!hit) score.missed++;
          else if (hit.id === film.id) score[category]++;
          else { console.error(row.src, "wrong", hit.id); score.wrong++; }
          const absent = match(index) || match(originalOthers) || match(others);
          if (!absent) score.absent++;
          else console.error(row.src,"false positive when absent",absent.id);
          // Simulate two editions sharing a still. Never select one arbitrarily.
          if (!match([row, { ...row, id:"other" }])) score.tied++;
        }
      }
      // Report the rest separately. These are correlated frames, including
      // consecutive title cards, so they cannot measure distinct-shot recall.
      const used = new Set([...film.refs,...film.more,...film.nearby,...film.different]);
      for (const file of fs.readdirSync(path.resolve(process.argv[3],film.id))) {
        if (!/^\d{3}\.jpg$/.test(file)) continue;
        const n = Number(file.slice(0,3));
        if (used.has(n)) continue;
        const row = await sample(film.id,n);
        if (!hasDetail(row.grid)) { remaining.lowDetail++; continue; }
        remaining.checked++;
        const match = candidates => compareFrames(row.grid,candidates);
        const local = match(index);
        const first = local || match(refs);
        const combined = first || match(all);
        if (first?.id === film.id) remaining.first++;
        if (combined?.id === film.id) remaining.combined++;
        else if (combined) remaining.wrong++;
        if (local || match(originalOthers) || match(others)) remaining.falseWhenAbsent++;
      }
    }
    console.log(engine.name(), score, remaining);
    assert.equal(remaining.wrong,0);
    assert.equal(remaining.falseWhenAbsent,0);
    assert(remaining.combined > remaining.first);
    assert.equal(score.wrong,0);
    assert.equal(score.absent,24);
    assert.equal(score.tied,24);
    assert(score.nearby >= (engine === chromium ? 12 : 11));
    assert(score.recovered > 0);
    assert(!hasDetail(new Uint8Array(720).fill(8)));
  } finally { await browser.close(); }
}
(async () => {
  await test(chromium);
  if (process.env.SCENE_TEST_WEBKIT) await test(webkit);
})().catch(e => { console.error(e); process.exitCode = 1; });
