// Pass the compiled fixture directory used by tests/scene-shelf.cjs.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
const get = (name) => createRequire(import.meta.url)(path.resolve(process.argv[2], "lib", name + ".js"));
const { emptyLibrary, applyOperations, applyMutation, projectLibrary, validateMutation, cleanTitle } =
  get("library-state");
const { libraryItems } = get("scene-shelf");
const { wrapped, activityStamp, validStamp, readHistory } = get("activity-history");
const { catalogueDates, leavingMatches } = get("smart-calendar");
const { dailyMovies, dailyRotation, recentFirst } = get("daily");
const { resolveHome, validHomePatch } = get("home-preferences");
const day = "2025-12-31",
  at = Date.parse(day + "T12:30Z"),
  time = { day, at };
const film = {
  name: "Fixture",
  id: "tmdb-movie-8",
  tmdbId: 8,
  year: 2026,
  kind: "movie",
  poster: null,
  backdrop: "https://image.tmdb.org/t/p/w780/test.jpg",
  genres: ["Drama"],
  offers: [{ key: "prime", type: "sub", name: "Prime Video", url: "https://example.org" }],
  summary: "",
};
const series = { ...film, id: "tmdb-tv-22", tmdbId: 22, kind: "series" };
const movie = (value) => ({ type: "title", title: film, fields: { watched: value } });
const episodes = (numbers, value = true) => ({
  type: "episode",
  title: series,
  season: 1,
  episodes: numbers,
  value,
});
const game = (value) => ({ type: "game-status", id: "astro-bot", value });
const chapters = (n) => ({
  type: "manga-progress",
  manga: {
    name: "Reading",
    id: "kitsu-38",
    slug: "reading",
    publication: "Ongoing",
    chapters: 200,
    volumes: 6,
    poster: null,
    summary: "",
  },
  fields: { chapters: n, status: "reading" },
});
assert.equal(cleanTitle(film).backdrop, film.backdrop);
assert.equal(validStamp(activityStamp()), true);
assert(!validStamp({ ...time, day: "2024-01-01" }));
assert.deepEqual(readHistory([false, { kind: "films", amount: "3" }]), []);
assert.equal(
  validateMutation({ ...time, id: "history-test-01", revision: 0, operations: [movie(true)] }).mutation.day,
  day,
);
assert.equal(
  validateMutation({
    id: "history-test-01",
    revision: 0,
    operations: [{ type: "history", action: "publish" }],
  }),
  null,
);
assert.equal(resolveHome({ titleStyle: "quick" }).titleStyle, "quick");
assert(!validHomePatch({ titleStyle: "broken" }));
let doc = applyOperations(emptyLibrary(), [episodes([1, 2]), chapters(40), { type: "gaming", value: true }]);
assert.equal(projectLibrary(doc).history.length, 0);
const mark = {
  ...time,
  id: "one",
  operations: [episodes([2, 3]), episodes([4]), chapters(42.5), game("finished"), movie(true)],
};
doc = applyMutation(doc, mark);
assert.deepEqual(wrapped(doc.history, "2025").counts, { films: 1, episodes: 2, chapters: 2.5, games: 1 });
assert.equal(applyMutation(doc, mark), doc);
let removed = applyMutation(doc, {
  ...time,
  id: "undo",
  operations: [movie(false), episodes([3, 4], false), chapters(40), game("later")],
  undoBase: null,
  undoOf: "one",
});
assert.deepEqual(removed.history, []);
const next = { at: Date.parse("2026-01-01T10:00Z"), day: "2026-01-01" };
doc = applyMutation(doc, {
  ...next,
  id: "two",
  operations: [episodes([4], false), chapters(41), game("playing"), movie(false)],
});
assert.deepEqual(wrapped(doc.history, "2025-12").counts, { films: 0, episodes: 1, chapters: 1, games: 0 });
assert.equal(wrapped(doc.history, "2026").days, 1);
assert.equal(recentFirst(libraryItems(projectLibrary(doc)), doc.history)[0].format, "game");
const history = (action) => ({ type: "history", action });
const paused = applyMutation(doc, { ...next, id: "three", operations: [history("pause")] });
assert.deepEqual(
  applyMutation(paused, { ...next, id: "four", operations: [movie(true)] }).history,
  doc.history,
);
const cleared = applyMutation(paused, { ...next, id: "five", operations: [history("clear")] });
assert.equal(cleared.history.length, 0);
assert.equal(cleared.manga["kitsu-38"].progress.chapters, 41);
assert.equal(
  applyMutation(cleared, { ...next, id: "six", operations: [history("resume"), movie(true)] }).history.length,
  1,
);
assert.equal(
  applyMutation(emptyLibrary(), { ...time, id: "old", operations: [{ ...movie(true), import: true }] })
    .history,
  undefined,
);
const alert = {
  service: "prime",
  kind: "movie",
  id: "alert",
  name: "Fixture",
  year: 2026,
  tmdbId: 8,
  date: "2026-01-02",
};
const match = (change = {}, selected = ["prime"]) =>
  leavingMatches([{ ...alert, ...change }], [film], selected, day);
assert.equal(match().length, 1);
assert.equal(match({ tmdbId: undefined }).length, 1);
for (const bad of [
  { service: "hulu" },
  { tmdbId: 3 },
  { kind: "series" },
  { date: "2025-12-30" },
  { date: "2026-01-30" },
  { date: "2026-02-31" },
  { tmdbId: undefined, year: 2025 },
])
  assert(!match(bad).length);
assert(!match({}, []).length);
const entries = [
  { format: "game", game: { date: day } },
  { format: "manga", manga: { startDate: day } },
  ...["cinema", "series", "streaming"].map((kind) => ({
    format: "movie",
    title: { upcomingRelease: { kind, date: day, service: "prime", label: "New" } },
  })),
];
assert.equal(catalogueDates(entries, ["prime"]).length, 5);
assert.equal(catalogueDates(entries, []).length, 4);
assert.notDeepEqual(dailyRotation([1, 2], day), dailyRotation([1, 2], next.day));
assert.equal(dailyMovies([film], [], [], day, ["prime"])[0].reason, "Included on Prime Video");
assert.match(
  dailyMovies([film], [], [{ title: series, rating: 5 }], day, ["prime"])[0].reason,
  /rated Fixture 5\/5/,
);
assert(
  !dailyMovies([film], [{ title: series, hidden: true }], [{ title: series, rating: 5 }], day, [
    "prime",
  ])[0].reason.includes("Fixture"),
);
console.log(
  "PASS Scene essentials · activity, privacy controls, calendar, leaving matches, daily picks, title layouts",
);
