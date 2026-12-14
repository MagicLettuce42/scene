const assert = require('node:assert/strict');
const path = require('node:path');
const lib = file => require(path.resolve(process.argv[2], 'lib', file + '.js'));
const { appliedFilters, defaultFilters } = lib('browse-filters');
const { parseExtraFilters, extraParams } = lib('catalogue-filters');
const { loadBrowseBatches } = lib('browse-loading');
const options = { service: 'Netflix', watchlist: false, saved: false, serviceOnly: false, series: false };
const initial = defaultFilters();
assert.deepEqual(appliedFilters(initial, options), []);
const extra = { yearFrom: 2010, yearTo: 2020, runtimeMax: 120, minRating: 7, language: 'ja' };
assert.deepEqual(parseExtraFilters(new URLSearchParams(extraParams(extra))), extra);
assert.equal(parseExtraFilters(new URLSearchParams('yearFrom=2025&yearTo=2020')), null);
const selected = { ...initial, provider: 'netflix', genre: 'Comedy', hideWatched: false,
  availability: 'available', sort: 'az', extra };
const chips = appliedFilters(selected, options);
assert.deepEqual(chips.map(c => c.label), [
  'Netflix', 'Comedy', 'From 2010', 'To 2020', '≤ 120 min', '7+ score', 'Japanese', 'Include watched', 'Title A–Z'
]);
for (const chip of chips) {
  const remaining = appliedFilters({ ...selected, ...chip.remove }, options);
  assert.deepEqual(remaining.map(c => c.key), chips.filter(c => c !== chip).map(c => c.key));
}
const saved = appliedFilters(selected, { ...options, watchlist: true, saved: true });
assert.ok(saved.some(c => c.label === 'Available now'));
assert.ok(!saved.some(c => c.key === 'watched'));
assert.ok(!appliedFilters(selected, { ...options, series: true }).some(c => c.key === 'runtimeMax'));
assert.deepEqual(appliedFilters(selected, { ...options, serviceOnly: true }), [chips[0]]);
assert.deepEqual(defaultFilters(), initial);

(async () => {
  const controller = new AbortController();
  let finish;
  const pending = new Promise(resolve => { finish = resolve; });
  const pages = [];
  const batch = loadBrowseBatches({
    page: 1, append: false, key: 'yearFrom=2020', signal: controller.signal, force: false,
    request: () => pending, onAttempt() {}, onPage: data => pages.push(data)
  });
  controller.abort();
  finish({ titles: [], page: 1, hasMore: true });
  await batch;
  assert.deepEqual(pages, [], 'a superseded filter request cannot overwrite newer results');
  console.log('PASS filter labels, independent removal, reset, year bounds, Watchlist, series and stale batches.');
})().catch(error => { console.error(error); process.exitCode = 1; });
