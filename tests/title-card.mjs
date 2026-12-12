// Use the same compiled fixture directory as tests/scene-essentials.mjs.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const require = createRequire(import.meta.url);
const component = (name) => require(path.resolve(process.argv[2], "app/components", name + ".js"));
const render = (type, props) => renderToStaticMarkup(createElement(type, props));
const { default: WatchOptions } = component("watch-options");
const { default: TitleSynopsis } = component("title-synopsis");
const { default: TitleExtras } = component("title-extras");
const { FeedbackButtons } = component("catalogue-cards");
const title = { id: "tmdb-movie-1", name: "Test film", kind: "movie", tmdbId: 1 };
const guide = { name: "Netflix", key: "netflix", type: "sub", url: "https://www.themoviedb.org/movie/1/watch" };
const prime = { ...guide, name: "Prime Video", key: "prime" };
const options = (offers, selected = ["netflix", "prime"]) => render(WatchOptions, { title, offers, selected });

const grouped = options([guide, prime, { ...guide, name: "Rental", type: "rent" }]);
assert.equal(grouped.match(/<a /g)?.length, 1);
assert.match(grouped, /Netflix/);
assert.match(grouped, /Prime Video/);
assert.doesNotMatch(grouped, /Rental/);
assert.equal(grouped.match(/View options/g)?.length, 1);
assert.doesNotMatch(options([guide, prime], ["prime"]), /Netflix/);
assert.match(options([guide], []), /No confirmed options/);

const direct = options([guide, { ...prime, linkKind: "direct", url: "https://example.com/play" }]);
assert.equal(direct.match(/<a /g)?.length, 2);
assert.match(direct, />Open</);
assert.match(direct, /View options/);
const fallback = options([{ ...prime, url: "javascript:alert(1)", linkKind: "direct" }]);
assert.doesNotMatch(fallback, /javascript:|>Open</);
assert.match(fallback, /View options/);
const mixed = options([prime, { ...guide, name: "BBC iPlayer", key: "bbc", type: "free" }], ["prime", "bbc"]);
assert.match(mixed, /TV Licence required/);
assert.match(mixed, /Subscription/);

const text = "A secret ending";
const masked = render(TitleSynopsis, { text, hidden: true });
assert.match(masked, /Show synopsis/);
assert.equal(masked.includes(text), false);
assert.equal(render(TitleSynopsis, { text, hidden: false }).includes(text), true);
assert.equal(render(TitleSynopsis, { text: "", hidden: true }), "");

const feedback = [{ title, watched: true }];
const actions = render(TitleExtras, { title, isSaved: () => true, feedback, selected: ["netflix"] });
assert.equal(actions.match(/aria-pressed="true"/g)?.length, 2);
assert.doesNotMatch(actions, /Trailer/);
assert.doesNotMatch(render(FeedbackButtons, { title, feedback, omitWatched: true }), /Watched/);
assert.match(render(FeedbackButtons, { title, feedback }), /Watched/);
console.log("PASS title actions, hidden spoilers, shared guides, provider links and service filters");
