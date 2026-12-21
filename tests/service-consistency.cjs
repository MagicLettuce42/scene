// Same saved film, same clock, three independent entry points. No live requests.
/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const path = require("node:path");
const lib = name => require(path.resolve(process.argv[2], "lib", name + ".js"));
const { watchlistAvailability } = lib("watchlist-availability");
const { collectionMatch } = lib("smart-collections");
const { screenCandidates } = lib("evening-plans");
const { applyOperations, emptyLibrary, projectLibrary, titleKey } = lib("library-state");
const { libraryItems } = lib("scene-shelf");
/* eslint-enable @typescript-eslint/no-require-imports */

const now = new Date("2026-11-03T22:00:00Z");
const ago = age => new Date(now.getTime() - age).toISOString();
const day = 86400000;
const offer = { type:"sub", name:"Netflix", key:"netflix", url:"https://example.invalid" };
const film = { id:"tmdb-movie-87", tmdbId:87, name:"Short film", kind:"movie", runtime:90, year:2024,
  live:true, checked:ago(0), availabilityRegion:"GB", genres:[], offers:[offer] };
function check(patch, status, selected = ["netflix"], region = "GB", service = "Netflix") {
  const title = { ...film, ...patch };
  const item = { key:"screen:" + titleKey(title), format:title.kind, group:"Saved", title };
  const rules = { format:title.kind, stage:"saved", onServices:true };
  assert.equal(watchlistAvailability(title, selected, now, region), status);
  const smart = collectionMatch(item, rules, selected, now, region);
  const planned = screenCandidates([item], {selected, region, feedback:[], plans:{}}, now);
  assert.equal(Boolean(smart?.reason), status === "available");
  assert.equal(Boolean(smart?.pending), Boolean(selected.length && status === "unchecked"));
  assert.equal(planned.length, Number(status === "available"));
  if (planned.length) {
    assert.equal(planned[0].service, service);
    assert(smart.reason.endsWith(" · " + service));
  }
  assert(collectionMatch(item, {...rules,onServices:undefined}, selected, now, region).reason);
}
check({}, "available");
check({checked:ago(day)}, "available");
check({checked:ago(-60000)}, "available");
for (const checked of [ago(day + 1), ago(25*3600000), undefined, "bad date", ago(-60001)]) check({checked},"unchecked");
check({live:false},"unchecked");
check({}, "unchecked", []);
check({}, "unchecked", ["netflix"], "US");
check({availabilityRegion:"US"}, "available", ["netflix"], "US");
check({}, "unavailable", ["prime"]);
for (const type of ["rent","buy"]) check({offers:[{...offer,type}]},"unavailable");
check({kind:"series",offers:[{...offer,type:"free",key:"bbc"}]}, "available", ["bbc"], "GB","BBC iPlayer");
check({upcomingRelease:{date:"2026-11-05",kind:"streaming",service:"netflix"}}, "upcoming");
check({tmdbId:71679, id:"tmdb-movie-71679", offers:[{...offer,key:"disney"}]}, "unavailable", ["disney"]);
const saved = applyOperations(emptyLibrary(), [
  {type:"service",key:"netflix",value:true},
  {type:"title",title:{...film,checked:ago(day+1)},fields:{saved:true}},
]);
const key = "screen:" + titleKey(film);
const record = { savedOn:"2026-05-01", snoozedUntil:"2026-11-12" };
saved.preferences.saveRecords = { [key]:record };
const refreshed = projectLibrary(applyOperations(saved,[{type:"refresh",title:film}]));
assert.deepEqual(refreshed.saveRecords[key],record);
assert.equal(libraryItems(refreshed)[0].group,"Saved");
console.log("PASS 24h boundary, missing, regional, corrected, paid, upcoming, refresh and Rescue records");
