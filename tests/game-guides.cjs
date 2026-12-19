// Pass the same compiled CommonJS output directory used by tests/gaming.cjs.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const get = file => require(path.resolve(process.argv[2], "lib", file + ".js"));
const { guides, guideForGame, validProgress } = get("game-guides");
const { complete, heading, locations, locked, matches, readProgress, xboxEntries } = get("game-guide-content");
const { emptyLibrary, projectLibrary, applyOperations, validateMutation } = get("library-state");
const { searchGames, filterGames } = get("gaming");
const guide = guides[0];
const load = file => JSON.parse(fs.readFileSync(path.join("public", "guides", guide.id, file + ".json"), "utf8"));
const data = load("guide");
const places = locations(load("locations"), data.categories);
const all = [...data.entries, ...places];
const story = all.filter(e => e.section === "story");
const goals = all.filter(e => e.section === "goals");
const byId = new Map(all.map(e => [e.id, e]));
const imported = {};
const full = {};
assert.equal(data.version, 1);
assert.equal(data.tips.length, 10);
assert.ok(data.credits.includes("Shipmind Labs") && data.credits.includes("tacinbau"));
assert.match(load("coast"), /^M[0-9., MZ]+Z$/);
assert.equal(data.categories.length, 52);
assert.equal(byId.size, all.length);
assert.equal(new Set(all.map(e => e.key)).size, all.length - 1, "only the finale is shared");
assert.equal(places.length, guide.counts.l);
assert.equal(story.length, guide.counts.m);
assert.equal(goals.length, guide.goals.length + 1);
assert.equal(all.filter(e => e.section === "side").length, guide.counts.s);
assert.equal(all.filter(e => e.section === "trophy").length, guide.counts.t);
for (const item of all) {
  assert.ok(item.name && item.filter && (item.hint || item.steps || item.section === "locations"), item.id);
  assert.match(item.url || item.second, /^https:\/\//);
  if (item.section === "locations") {
    assert.ok(Number.isFinite(item.x) && Number.isFinite(item.y));
    assert.ok(data.categories.some(c => c.key === item.area));
  }
  if (item.id !== "finish") {
    imported[item.id] = item.target || true;
    full[item.key] = item.target || 1;
  }
}
for (const [i, entry] of story.entries()) {
  assert.equal(entry.key, "m" + (i + 1));
  assert.ok(entry.steps.length > 1 && !locked(entry, entry));
}
for (const [i, goal] of goals.entries()) {
  if (i > 0) assert.equal(guide.goals[i - 1], goal.max || goal.target);
  assert.ok(complete(goal, full));
  if (goal.area) assert.ok(places.some(p => p.area === goal.area));
}
assert.equal(complete(goals[0], { m91: 1 }), true);
assert.equal(locked(story[1], story[0]), true);
assert.equal(heading(story[1], true), "Mission 2");
assert.equal(matches(story[1], ["fishing"], true, true), false);
assert.equal(matches(story[1], ["fishing"], false, true), true);
assert.equal(matches(story[1], ["mission", "2"], true, true), true);
assert.equal(locked(data.entries.find(e => e.hidden)), true);
const trophies = data.entries.filter(e => e.section === "trophy");
assert.deepEqual(["Platinum", "Gold", "Silver", "Bronze"].map(grade => trophies.filter(e => e.filter === grade).length), [1, 2, 6, 46]);
assert.ok(trophies.every(e => e.info && e.hint && e.url && validProgress(guide, { [e.key]: 1 })));
const achievements = xboxEntries(data).filter(e => e.section === "trophy");
assert.equal(achievements.length, guide.counts.x);
assert.equal(achievements.reduce((total, e) => total + e.score, 0), 1000);
assert.equal(achievements.filter(e => e.hidden).length, 28);
assert.ok(achievements.every(e => e.info && validProgress(guide, { [e.key]: 1 })));
assert.equal(complete(achievements[0], {t1:1}), false);
assert.equal(complete(achievements[0], {x1:1}), true);
assert.equal(places.filter(p => p.area === "flamingo").length, 132);
assert.equal(byId.get("cocaine-flamingos").target, 100);
assert.equal(byId.get("cocaine-flamingos").max, 125);

const read = (progress, version = 2) => readProgress(guide, all, JSON.stringify({ game: guide.preview, version, progress }));
assert.deepEqual(read(imported), full);
assert.deepEqual(read(full, 3), full);
assert.throws(() => read({ unknown: true }));
assert.throws(() => readProgress(guide, all, '{"game":"other","version":3,"progress":{}}'));
for (const q of ["GTA 6", "GTA6", "GTA VI", "Grand Theft Auto 6"]) {
  assert.equal(guideForGame(searchGames(q, true)[0]), guide);
}
assert.deepEqual(searchGames("gta 6", false), []);
assert.equal(guideForGame({id:"igdb-1234", source:"igdb", sourceUrl:guide.igdb + "/"}), guide);
assert.equal(guideForGame({id:"igdb-1234", source:"igdb", sourceUrl:guide.igdb + "i"}), undefined);
assert.equal(filterGames({tab:"upcoming", platform:"all", genre:"all", status:"all"}, [], {}).some(g => g.id === guide.id), false);

const op = (values, replace = false) => ({ type: "guide-progress", guide: guide.id, values, replace });
const valid = operation => validateMutation({ id:"scene-guide-regression", revision:0, operations:[operation] });
assert.ok(valid(op(full, true)));
for (const bad of [null, true, "yes", [], {s1:null}, {m1:"1"}, {m1:1.5}, {g2:-1}, {m92:1}, {m0:1},
    {l9380:1}, {g35:1}, {g1:101}, {l1:2}, {t55:2}, {x56:1}, {s116:1}, {constructor:1}, JSON.parse('{"__proto__":1}')]) {
  assert.equal(validProgress(guide, bad), false);
  assert.equal(valid(op(bad)), null);
}
assert.equal(valid({ ...op({m1:1}), guide:"other" }), null);
assert.equal(valid(op({}, "yes")), null);
const original = emptyLibrary();
const first = applyOperations(original, [op({m1:1}), {type:"game-status", id:guide.id, value:"playing"}]);
const second = applyOperations(first, [op({t2:1}), op({l1:1}), {type:"gaming",value:false}]);
assert.deepEqual(first.gameGuides[guide.id], {m1:1});
assert.deepEqual(projectLibrary(second).gameGuides[guide.id], {m1:1,t2:1,l1:1});
assert.deepEqual(projectLibrary(original).gameGuides, {});
const undo = applyOperations(second, [op({m1:0})]);
assert.deepEqual(undo.gameGuides[guide.id], {t2:1,l1:1});
const replaced = applyOperations(undo, [op(full, true)]);
assert.deepEqual(projectLibrary(replaced).gameGuides[guide.id], full);
const reset = applyOperations(replaced, [op({}, true)]);
assert.deepEqual(reset.gameGuides, {});
assert.equal(reset.games[guide.id], "playing");
console.log("PASS: guide content, spoiler search, game matching, all progress keys, import, validation and retention.");
