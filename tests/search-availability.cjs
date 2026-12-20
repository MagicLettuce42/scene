const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
// Load the production components and the actual page filtering callback.
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (mod, file) => {
  mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020,
    jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
  }}).outputText, file);
};
const { filterTitles } = require('../lib/catalogue.ts');
const { visibleSuggestions } = require('../lib/preferences.ts');
const { matchesExtra, noExtraFilters } = require('../lib/catalogue-filters.ts');
const source = ts.createSourceFile('page.tsx', fs.readFileSync(path.join(__dirname, '../app/page.tsx'), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let callback, matching;
function visit(node) {
  if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'filtered') callback = node.initializer.arguments[0].getText(source);
  if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'matchingTitles') matching = node.initializer.arguments[0].getText(source);
  ts.forEachChild(node, visit);
}
visit(source);
assert.ok(callback && matching);
const matchSource = ts.transpile(`const matchingTitles = ${matching};`, { target: ts.ScriptTarget.ES2020 });
const title = { id: 'tmdb-tv-999999', name: 'Blue Planet III', kind: 'series', year: 2026,
  genres: ['Documentary'], summary: '', poster: null, offers: [], live: true };
const confirmed = { ...title, id: 'confirmed', offers: [{ key: 'bbc', name: 'BBC iPlayer', type: 'free', url: 'https://www.bbc.co.uk/iplayer' }] };
const elsewhere = { ...title, id: 'elsewhere', offers: [{ key: 'netflix', name: 'Netflix', type: 'sub', url: 'https://www.netflix.com' }] };
const paid = { ...confirmed, id: 'paid', offers: [{ ...confirmed.offers[0], type: 'rent' }] };
const context = { filterTitles, visibleSuggestions, matchesExtra, base: [title, confirmed, elsewhere, paid],
  view: 'discover', guide: null, submitted: 'Blue Planet', kind: 'all', genre: 'all', offer: 'all',
  selected: ['bbc'], activeProvider: 'mine', feedback: [], hideWatched: true,
  extra: noExtraFilters(), browsing: false, sort: 'relevance', availability: 'all', watchlistTab: 'saved' };
const filter = (changes = {}) => vm.runInNewContext(`${matchSource}\n(${callback})()`, { ...context, ...changes });
assert.deepEqual(Array.from(filter(), t => t.id), ['confirmed']);
assert.deepEqual(Array.from(filter({ guide: {}, selected: ['bbc'] }), t => t.id), ['confirmed']);
assert.equal(filter({ selected: [] }).length, 0);
assert.equal(filter({ offer: 'sub' }).length, 0);
assert.deepEqual(Array.from(filter({ selected: ['netflix'] }), t => t.id), ['elsewhere']);
assert.equal(filter({ genre: 'Comedy' }).length, 0);
assert.equal(filter({ extra: { ...noExtraFilters(), yearTo: 2025 } }).length, 0);
assert.equal(filter({ feedback: [{ title, hidden: true }] }).some(t => t.id === title.id), false);
assert.deepEqual(Array.from(filter({ submitted: '' }), t => t.id), ['confirmed']);

const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const SearchResults = require('../app/components/search-results.tsx').default;
const WatchOptions = require('../app/components/watch-options.tsx').default;
const actions = { selected: ['bbc'], offer: 'all', feedback: [], isSaved: () => false,
  onSave() {}, onOpen() {}, onFeedback() {}, onServices() {}, onPerson() {}, onMorePeople() {} };
const render = (titles, query = 'Blue Planet III', state = {}) => renderToStaticMarkup(React.createElement(SearchResults,
  { ...actions, titles, query, people: [], peopleHasMore: false, peopleMessage: '', busy: false, ...state }));
for (const state of [{ busy: true }, { checking: true },
  { gameResults: [], gameBusy: true, mediaScope: 'games', onGameStatus() {} }]) {
  const pending = render([], 'Resident Evil', state);
  assert.match(pending, /<h3 id="title-results-heading">/);
  assert.match(pending, state.gameBusy ? /Searching the games catalogue/ : /Checking streaming availability/);
  assert.equal((pending.match(/class="skeleton-card"/g) || []).length, 6);
  assert.doesNotMatch(pending, /quiet-empty|No matching/);
}
assert.doesNotMatch(render([], 'Failed', { searchFailed: true }), /No matching|data-state="search"/);
assert.doesNotMatch(render([], 'Unavailable', { gameResults: [], onGameStatus() {}, gameMessage: 'Service unavailable' }), /No matching|data-state="search"/);
assert.match(render([], 'Edit', { onEditSearch() {} }), /Edit search/);
const partial = render([confirmed], 'Blue Planet III', { checking: true });
assert.match(partial, /class="title-card"/);
assert.doesNotMatch(partial, /skeleton-card|quiet-empty/);
const html = render([title]);
assert.doesNotMatch(html, /class="title-card"/);
assert.doesNotMatch(render([elsewhere, paid]), /class="title-card"/);
assert.match(html, /iplayer\/search\?q=Blue%20Planet%20III/);
assert.doesNotMatch(html, /Unavailable on your services/);
assert.match(render([confirmed]), /class="title-card"/);
assert.doesNotMatch(render([confirmed]), /class="unknown-availability"/);
assert.match(render([], 'Blue & Ocean?'), /iplayer\/search\?q=Blue%20%26%20Ocean%3F/);
assert.match(render([]), /No titles found/);
assert.match(render([elsewhere]), /Matching titles have no confirmed subscription or free listing/);
const details = renderToStaticMarkup(React.createElement(WatchOptions, { title, offers: [], selected: ['bbc'] }));
assert.match(details, /No confirmed options on your services/);
assert.match(details, /Search BBC iPlayer/);
const netflixDetails = renderToStaticMarkup(React.createElement(WatchOptions, { title, offers: [], selected: ['netflix'] }));
assert.doesNotMatch(netflixDetails, /Search BBC iPlayer/);
console.log('PASS: results and browsing show selected subscriptions/free offers only; unknown, other-service and rental listings stay hidden; empty and provider-search states respect selected services.');
