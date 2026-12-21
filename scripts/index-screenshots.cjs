// Run from the repository root with the same CommonJS fixture path and Playwright as the tests.
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require(process.env.SCENE_PLAYWRIGHT_PATH || "playwright");
const titles = require("../lib/seed.json");
const games = require("../lib/game-catalogue.json");
/* eslint-enable @typescript-eslint/no-require-imports */
const references = new Map();
for (const t of titles) references.set(t.poster, t.id);
const stem = name => path.basename(name).replace(/(-cover)?\.[^.]+$/, "");
for (const file of fs.readdirSync("public/games").sort()) {
  const game = games.find(g => stem(g.image) === stem(file));
  if (game) references.set("/games/" + file, game.id);
}
for (const item of [...titles, ...games]) {
  if (![...references.values()].includes(item.id)) throw Error("Missing artwork for " + item.id);
}

async function run() {
  const browser = await chromium.launch(process.env.SCENE_CHROMIUM ? { executablePath: process.env.SCENE_CHROMIUM } : {});
  try {
    const page = await browser.newPage();
    const code = fs.readFileSync(path.resolve(process.argv[2], "lib/screenshot-match.js"), "utf8");
    await page.addScriptTag({ content: "window.exports = {};\n" + code });
    const out = [];
    for (const [src, id] of references) {
      const data = fs.readFileSync("public" + src);
      const grid = await page.evaluate(async data => {
        const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
        const result = await window.exports.readFrame(new File([bytes], "art"));
        return btoa(String.fromCharCode(...result.grid));
      }, data.toString("base64"));
      out.push({ id, src, grid });
    }
    fs.writeFileSync("lib/screenshot-index.json", "[\n" + out.map(row => JSON.stringify(row)).join(",\n") + "\n]\n");
    console.log(out.length + " reference images across " + new Set(out.map(r=>r.id)).size + " titles");
  } finally { await browser.close(); }
}
run().catch(err => { console.error(err); process.exitCode = 1; });
