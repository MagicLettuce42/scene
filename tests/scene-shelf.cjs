// Run with the same compiled fixture directory as tests/undo-sync.cjs.
const assert = require("node:assert/strict");
const path = require("node:path");
const get = (name) => require(path.resolve(process.argv[2], "lib", name + ".js"));
const { applyOperations, emptyLibrary, projectLibrary, validateMutation } = get("library-state");
const { libraryItems, localDay, mixShelf } = get("scene-shelf");
const { defaultHome, resolveHome } = get("home-preferences");
const valid = (op) => validateMutation({ id: "test-library-operation", revision: 0, operations: [op] });
const series = { ...get("catalogue").titles[0], kind: "series", id: "tmdb-tv-123", tmdbId: 123 };
const manga = {
  name: "Fixture",
  id: "kitsu-94",
  slug: "fixture",
  poster: null,
  summary: "",
  publication: "Ongoing",
  chapters: null,
  volumes: null,
};
let doc = applyOperations(emptyLibrary(), [
  { type: "title", title: series, fields: { saved: true } },
  { type: "episode", title: series, season: 1, episodes: [1, 2], value: true },
  { type: "gaming", value: true },
  { type: "game-status", id: "astro-bot", value: "playing" },
  { type: "manga-progress", manga, fields: { status: "reading", chapters: 3, volumes: 1 } },
]);
let library = projectLibrary(doc),
  items = libraryItems(library);
assert.deepEqual(
  mixShelf(items).map((i) => i.format),
  ["series", "game", "manga"],
);
assert.equal(
  items.filter((i) => i.group === "In progress").length,
  3,
  "a saved tracked series appears only once",
);
assert.equal(libraryItems({ ...library, gamingEnabled: false }).length, 2);
const plan = { type: "plan", date: "2028-02-29", key: items[0].key };
assert.ok(valid(plan));
assert.ok(valid({ ...plan, date: null }));
for (const date of ["2027-02-29", "yesterday", "2028-02-29T01:00:00Z", 0, {}])
  assert.equal(valid({ ...plan, date }), null);
for (const key of ["__proto__", "other:12", 20, "manga:"]) assert.equal(valid({ ...plan, key }), null);
let scheduled = applyOperations(doc, [plan, { ...plan, key: items[1].key, date: "2028-03-01" }]);
let moved = applyOperations(scheduled, [{ ...plan, date: "2028-03-03" }]);
assert.deepEqual(projectLibrary(doc).plans, {});
assert.equal(projectLibrary(scheduled).plans[items[0].key], "2028-02-29");
assert.equal(projectLibrary(moved).plans[items[0].key], "2028-03-03");
assert.deepEqual(projectLibrary(applyOperations(moved, [{ ...plan, date: null }])).plans, {
  [items[1].key]: "2028-03-01",
});
assert.equal(localDay(new Date(2027, 0, 1, 0, 3)), "2027-01-01");
for (const formats of [[], ["game", "game"], ["unknown"]])
  assert.equal(valid({ type: "home", fields: { formats } }), null);
assert.equal(valid({ type: "home", fields: { shelf: "broken" } }), null);
assert.ok(valid({ type: "home", fields: { shelf: "list", formats: ["manga"] } }));
assert.deepEqual(
  resolveHome({ hidden: defaultHome().sections.filter((id) => !["reading", "manga"].includes(id)) }).formats,
  ["manga"],
);
console.log(
  "PASS: mixed shelf, gaming visibility, plan validation, moves, removals and migrated preferences.",
);
