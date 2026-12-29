// Measure recognition on small browser captures of existing artwork. These are
// transformations of the known images, not a benchmark of unfamiliar scenes.
/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require(process.env.SCENE_PLAYWRIGHT_PATH || "playwright");
const modulePath = path.resolve(process.argv[2], "lib/screenshot-match.js");
const { artworkIndex, compareFrames } = require(modulePath);
const assets = [...require("../lib/seed.json"), ...require("../lib/game-catalogue.json")];
/* eslint-enable @typescript-eslint/no-require-imports */

async function run() {
  const index = await artworkIndex();
  const browser = await chromium.launch(process.env.SCENE_CHROMIUM ?
    { executablePath: process.env.SCENE_CHROMIUM, args: ["--no-sandbox"] } : {});
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
    await page.setContent(`<style>
      body { margin:0; background:#000; overflow:hidden }
      img { width:100vw; height:100vh; display:block }
      footer { position:fixed; bottom:8%; left:0; right:0; font:bold 13px sans-serif;
        color:white; text-align:center; text-shadow:1px 1px 1px black; visibility:hidden }
      .zoom img { transform:scale(1.12) }
      .subtitles footer { visibility:visible }
      .pillarbox img { width:80%; margin:auto }
      .letterbox img { height:78%; margin-top:6.18% }
    </style><img><footer>We should go back to the station.</footer>`);
    await page.addScriptTag({ content: "window.exports = {};\n" + fs.readFileSync(modulePath, "utf8") });
    const counts = { resized:0, zoom:0, subtitles:0, letterbox:0, pillarbox:0 };
    const incorrect = [];
    for (const item of assets) {
      const file = "public" + (item.poster || item.image);
      const type = file.endsWith(".jpg") ? "jpeg" : file.split(".").pop();
      const data = "data:image/" + type + ";base64," + fs.readFileSync(file).toString("base64");
      await page.locator("img").evaluate(async (img, src) => { img.src = src; await img.decode(); }, data);
      for (const style of Object.keys(counts)) {
        await page.evaluate(name => { document.body.className = name; }, style);
        const bytes = await page.screenshot({ type:"jpeg", quality:76 });
        const grid = await page.evaluate(async data =>
          [...(await window.exports.readFrame("data:image/jpeg;base64," + data)).grid], bytes.toString("base64"));
        const result = compareFrames(new Uint8Array(grid), index);
        if (result?.id === item.id) counts[style]++;
        else if (result) incorrect.push([style, item.id, result.id]);
      }
    }
    console.log("Correct out of", assets.length, counts);
    assert.deepEqual(incorrect, [], "Show an uncertain result instead of selecting a different title");
    for (const n of Object.values(counts)) assert(n >= 0.9 * assets.length, "Check recognition regression");
    for (let i = 0; i < 256; i += 4) assert.equal(compareFrames(new Uint8Array(720).fill(i), index), null);
    console.log("PASS no incorrect titles and 64 blank-screen controls");
  } finally { await browser.close(); }
}
run().catch(err => { console.error(err); process.exitCode = 1; });
