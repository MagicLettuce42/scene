// Compile lib/screenshot-match.ts with the other CommonJS fixtures and supply the output directory.
/* eslint-disable @typescript-eslint/no-require-imports -- Read local test fixtures and Playwright. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium, webkit } = require(process.env.SCENE_PLAYWRIGHT_PATH || "playwright");
const modulePath = path.resolve(process.argv[2], "lib/screenshot-match.js");
const { compareFrames, identifyFrame, frameType, readFrame, artworkIndex } = require(modulePath);


const grid = n => new Uint8Array(720).fill(n);
const refs = [{ id: "a", src: "one", grid: grid(140) }, { id: "b", src: "two", grid: grid(40) }];
assert.deepEqual(compareFrames(grid(43), refs), { id: "b", src: "two", level: "close" });
assert.deepEqual(compareFrames(grid(120), refs), { id: "a", src: "one", level: "possible" });
assert.equal(compareFrames(grid(220), refs), null);
assert.equal(compareFrames(grid(40), [...refs, { id: "c", src: "three", grid: grid(45) }]), null);
assert.equal(compareFrames(grid(40), [...refs, { id: "b", src: "three", grid: grid(45) }]).id, "b");
assert.equal(compareFrames(grid(40), []), null);
// Two editions use the same file. A weak hit or an unrelated close
// contender must not produce a misleading shortlist.
const editions = [refs[1], { ...refs[1], id:"remake" }];
assert.deepEqual(identifyFrame(grid(41), editions), {level:"shared",ids:["b","remake"]});
assert.equal(compareFrames(grid(41), editions), null);
assert.equal(identifyFrame(grid(54), editions), null);
assert.equal(identifyFrame(grid(41), [...editions, { id:"other",src:"three",grid:grid(44) }]), null);
assert.equal(identifyFrame(grid(41), [refs[1], { ...refs[1], id:"c",src:"different" }]), null);
assert.equal(identifyFrame(grid(140), [...editions,refs[0]]).id, "a");
// A dim frame can pass the distance threshold with all highlights misplaced.
const left = grid(5), right = grid(5);
for (let i = 0; i < left.length; i++) {
  if (i % 60 < 6) left[i] = 50;
  if (i % 60 >= 54) right[i] = 50;
}
assert.equal(compareFrames(left,[{ ...refs[0], grid:right }]),null);
assert.equal(compareFrames(left,[{ ...refs[0], grid:left }]).level,"close");
assert.equal(compareFrames(new Uint8Array(0), refs), null);
assert.equal(frameType(Buffer.from("<svg></svg>")), null);
assert.equal(frameType(Buffer.from("ffd8ff", "hex")), "image/jpeg");
assert.equal(frameType(Buffer.from("89504e470d0a1a0a", "hex")), "image/png");

async function run() {
  for (const size of [0, 10 * 1024 * 1024 + 1]) {
    await assert.rejects(readFrame({ size }), /10 MB/);
  }
  const index = await artworkIndex();
  const entries = index.filter(i => i.src);
  const expected = [...require("../lib/seed.json"), ...require("../lib/game-catalogue.json")];
  assert.deepEqual(new Set(entries.map(i => i.id)), new Set(expected.map(t => t.id)));
  for (const row of index) assert.equal(compareFrames(row.grid,index)?.id,row.id);
  for (const engine of process.env.SCENE_TEST_WEBKIT === "1" ? [chromium, webkit] : [chromium]) {
    const browser = await engine.launch(engine === chromium && process.env.SCENE_CHROMIUM ?
      { executablePath: process.env.SCENE_CHROMIUM, args: ["--no-sandbox"] } : engine === webkit ? { executablePath: webkit.executablePath() } : {});
    try {
      const page = await browser.newPage();
      const requests = [];
      page.on("request", request => { if (/^https?:/.test(request.url())) requests.push(request.url()); });
      await page.addScriptTag({ content: "window.exports = {};\n" + fs.readFileSync(modulePath, "utf8") });
      for (const ref of [...entries, { src: "/branding/screening-room.webp" }]) {
        const bytes = fs.readFileSync(path.resolve(__dirname, "../public" + ref.src));
        assert(frameType(bytes));
        const grid = await page.evaluate(async data => {
          const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
          const file = new File([bytes], "unnamed", { type: "" });
          return [...(await window.exports.readFrame(file)).grid];
        }, bytes.toString("base64"));
        assert.equal(compareFrames(new Uint8Array(grid), index)?.id, ref.id, ref.src);
      }
      // Capture a cropped screenshot at a phone width, distinct from its source asset.
      await page.setViewportSize({ width: 320, height: 180 });
      const source = entries.find(row => row.id === "film-interstellar");
      const poster = fs.readFileSync(path.resolve(__dirname, "../public" + source.src));
      await page.setContent('<style>body{margin:0;overflow:hidden}img{width:100vw;height:100vh;transform:scale(1.12)}</style><img>');
      await page.locator("img").evaluate(async (image, data) => {
        image.src = "data:image/jpeg;base64," + data;
        await image.decode();
      }, poster.toString("base64"));
      const shot = await page.screenshot({type:"jpeg", quality:76});
      const crop = await page.evaluate(async data => [...(await window.exports.readFrame(data)).grid],
        "data:image/jpeg;base64," + shot.toString("base64"));
      assert.equal(compareFrames(new Uint8Array(crop), index)?.id, source.id);
      assert.deepEqual(requests, []);
      console.log(engine.name(), "PASS all", entries.length, "images for", expected.length, "titles and unrelated image");
    } finally { await browser.close(); }
  }
}
run().catch(err => { console.error(err); process.exitCode = 1; });
