const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(process.argv[2]), get = p => require(path.join(root, p));
const React = require('react');
const original = Object.fromEntries(['useState', 'useRef', 'useMemo', 'useCallback', 'useEffect'].map(k => [k, React[k]]));
const storage = () => { const entries = new Map(); return { getItem: k => entries.get(k) || null,
  setItem: (k, v) => entries.set(k, v), removeItem: k => entries.delete(k) }; };
global.sessionStorage = storage(); global.localStorage = storage();
global.location = { search: '', hash: '', pathname: '/' }; global.history = { replaceState() {} };
global.window = { scrollY: 0, innerHeight: 800, addEventListener() {}, removeEventListener() {}, scrollTo(options) {this.scrollY=options.top;} };
global.document = { documentElement: { dataset: {}, scrollHeight: 800 }, body: { style: {} }, getElementById() { return null; } };
global.requestAnimationFrame = () => 1; global.cancelAnimationFrame = () => {};
global.ResizeObserver = class { observe() {} disconnect() {} };
const boundary = get('lib/auth/session-boundary.js'); boundary.setSessionAccount('filter-a');
const account = { id: 'filter-a', name: 'Fixture', role: 'member' };
get('app/components/scene-access.js').useAccount = () => account;
get('lib/use-mobile-viewport.js').useMobileViewport = () => {};
get('app/components/updates-inbox.js').useSceneUpdates = () => ({unread:0,rows:[],errors:[],busy:false});
get('app/components/privacy-consent.js').usePrivacyConsent = () => ({ performance: false, choose() {}, open() {} });
let halloweenActive = true;
get('app/components/seasonal.js').useHalloween = () => halloweenActive;
const { titles, filterTitles } = get('lib/catalogue.js');
const searchCalls=[];get('lib/search-client.js').streamSearch = async (url, signal, update) => {searchCalls.push(url);update({titles,page:1,hasMore:false},true);};
const library = { ...get('lib/library-state.js').projectLibrary(get('lib/library-state.js').emptyLibrary()),
  ready: true, loaded: true, onboarded: true, selected: ['netflix', 'disney'], saved: titles.slice(0, 10),
  status: 'saved', home: { ...get('lib/home-preferences.js').defaultHome(), startView: 'discover', sections: ['personal', 'arrivals', 'leaving', 'tonight', 'popular'], hidden: [], density: 'comfortable' } };
get('lib/use-library-sync.js').useLibrarySync = () => library;
get('lib/auth/client.js').sceneFetch = async () => Response.json({ live: true, source: 'tmdb' });
let waitForBrowse;
const calls = [];
const cache = get('lib/client-cache.js'); cache.readCache = () => null; cache.writeCache = () => {};
cache.cachedJSON = async url => {
  calls.push(url);
  const p = new URL(url, 'https://fixture.invalid').searchParams;
  if (p.has('yearFrom')) await waitForBrowse;
  return { titles: filterTitles(titles, { kind: p.get('kind') === 'tv' ? 'series' : p.get('kind') || 'all',
    genre: 'all', offer: 'all', provider: 'all', mine: true, selected: (p.get('services') || 'netflix,disney').split(',') }),
    people: [], page: 1, hasMore: false, capped: false, genres: [], message: null };
};
const Home = get('app/page.js').default;
const Catalogue = () => { const boundary = Home().props.children.type(); const child = boundary.props.children; return child.type(child.props); };
let hooks = [], index = 0, pending = [], dirty = false;
React.useState = initial => {
  const i = index++; if (!(i in hooks)) hooks[i] = typeof initial === 'function' ? initial() : initial;
  return [hooks[i], next => { const value = typeof next === 'function' ? next(hooks[i]) : next;
    if (!Object.is(value, hooks[i])) { hooks[i] = value; dirty = true; } }];
};
React.useRef = initial => { const i = index++; return hooks[i] ||= { current: initial }; };
React.useMemo = fn => { index++; return fn(); };
React.useCallback = fn => { index++; return fn; };
React.useEffect = (fn, deps) => {
  const i = index++, old = hooks[i];
  if (!old || !deps || deps.some((v, j) => !Object.is(v, old.deps?.[j]))) {
    hooks[i] = { deps, cleanup: old?.cleanup }; pending.push(() => { hooks[i].cleanup?.(); hooks[i].cleanup = fn(); });
  }
};
let tree;
async function render() {
  for (let attempts = 0; attempts < 12; attempts++) {
    index = 0; dirty = false; pending = []; tree = Catalogue();
    for (const effect of pending) effect();
    await new Promise(resolve => setImmediate(resolve));
    if (!dirty) return;
  }
  throw Error('Render did not settle');
}
function nodes(value) {
  if (!value || typeof value !== 'object') return [];
  if (Array.isArray(value)) return value.flatMap(nodes);
  // Watchlist controls now live in explicit disclosure-panel slots.
  const slots = value.type === get('app/components/watchlist-toolbar.js').default
    ? ['collections', 'sort', 'settings', 'syncDetails'].flatMap(key => nodes(value.props[key])) : [];
  return [value, ...nodes(value.props?.children), ...slots];
}
const node = predicate => { const found = nodes(tree).find(predicate); assert.ok(found, 'expected UI node'); return found; };
const scope = () => node(n => n.type === get('app/components/service-scope.js').default);
const drawer = () => nodes(tree).find(n => n.type === get('app/components/motion-drawer.js').default);
const service = (key) => {
  const group = node(n => n.props?.['aria-label'] === 'Search within');
  const choices = nodes(group).filter(n => n.type === 'button');
  assert.equal(choices.filter(n => n.props['aria-pressed']).length, 1);
  const choice = choices.find(n => key ? n.props.value === key : n.props['aria-pressed']);
  assert.ok(choice);
  return choice;
};
const filterToggle = () => node(n => n.type === 'button' && n.props['aria-label']?.startsWith('Filters and services'));
const extra = () => node(n => n.type === get('app/components/extra-filters.js').default);
async function openFilters() {
  if (drawer()) return;
  filterToggle().props.onClick();
  await render();
  assert.ok(drawer());
}
async function apply() {
  drawer().props.onApply();
  await render();
  assert.ok(!drawer(), 'Apply closes the sheet');
}
const navigate = label => node(n => n.type === get('app/components/scene-navigation.js').default).props.onNavigate(({Discover:'discover',Films:'films','TV series':'series',Upcoming:'upcoming',Watchlist:'watchlist'})[label]);
async function choose(value) {
  if (nodes(tree).some(n => n.type === get('app/components/service-scope.js').default)) {
    scope().props.onChange(value); await render(); return;
  }
  await openFilters();
  const before = calls.length;
  if (service().props.value !== value) service(value).props.onClick();
  await render();
  assert.equal(calls.length, before, 'editing a service does not issue a browse request');
  await apply();
}
(async () => {
  try {
    await render();
    const Navigation = get('app/components/scene-navigation.js').default;
    const nav = () => node(n => n.type === Navigation);
    nav().props.onSurface('search'); await render();
    const row = node(n => n.props?.className?.includes('search-with-filters'));
    assert.equal(row.props.children[1], filterToggle());
    assert.ok(nodes(row.props.children[0]).some(n => n.props?.id === 'search'));
    assert.equal(filterToggle().props.children.props.size, 20);
    assert.equal(filterToggle().props['aria-expanded'], false);
    assert.ok(!nodes(tree).some(n => n.type === get('app/components/service-scope.js').default));
    await openFilters();
    assert.equal(filterToggle().props['aria-expanded'], true);
    assert.equal(drawer().props.children[0].props.className, 'filter-services');
    service('netflix').props.onClick(); await render();
    assert.equal(service().props.value, 'netflix');
    drawer().props.onClose(); await render(); await openFilters();
    assert.equal(service().props.value, 'mine', 'dismiss discards the temporary selection');
    service('disney').props.onClick(); await render();
    library.selected = ['netflix']; await render();
    assert.equal(service().props.value, 'mine', 'removed services cannot stay selected');
    library.selected = ['netflix','disney']; await render();
    service('netflix').props.onClick(); await render(); await apply();
    assert.equal(filterToggle().props['aria-label'], 'Filters and services, 1 active filter');
    assert.deepEqual(library.selected, ['netflix','disney']);
    node(n => n.props?.children === 'Clear all').props.onClick(); await render();
    assert.equal(filterToggle().props['aria-label'], 'Filters and services');
    navigate('Discover'); await render();
    const searchFor = async query => {
      nav().props.onSurface('search'); await render();
      node(n => n.props?.id === 'search').props.onChange({target:{value:query}}); await render();
      await node(n => n.type === 'form' && n.props.role === 'search').props.onSubmit({preventDefault(){}}); await render();
    };
    await searchFor('Resident Evil');
    assert.equal(nav().props.submitted, true);
    navigate('Discover'); await render();
    assert.equal(nav().props.submitted, false, 'Discover exits search even when it is already the underlying tab');
    assert.ok(nodes(tree).some(n => n.type === get('app/components/tonight.js').default && n.props.featured), 'Discover home content returns');
    await searchFor('short horror films');
    navigate('Watchlist'); await render();
    navigate('Discover'); await render();
    assert.equal(nav().props.submitted, false, 'returning to Discover does not restore its old search');
    assert.equal(get('lib/tab-memory.js').readTabs(account.id).tabs.discover.submitted, '', 'saved Discover snapshot is clean');
    window.scrollY = 900; navigate('Discover'); await render();
    assert.equal(window.scrollY, 0, 'tapping Discover again returns to the top');
    assert.ok(scope(), 'service scope is visible without expanding Filters');
    assert.equal(scope().props.provider, 'mine');
    assert.deepEqual(scope().props.selected, ['netflix', 'disney']);
    const homeOrder = () => nodes(tree).filter(n => n.props?.className === 'home-section').map(n => n.key);
    const initialHome = library.home;
    const allSections=get('lib/home-preferences.js').defaultHome().sections;
    library.home={...initialHome,sections:['manga','reading',...allSections.filter(id=>!['manga','reading'].includes(id))],hidden:allSections.filter(id=>!['manga','reading'].includes(id))};await render();
    assert.deepEqual(homeOrder(),['manga','reading'],'Manga focus replaces film shelves on Discover');
    assert.ok(!nodes(tree).some(n=>n.type===get('app/components/for-you.js').default),'film recommendations stay hidden in Manga focus');
    assert.ok(!nodes(tree).some(n=>n.type===get('app/components/daylight-watchlist.js').default),'film watchlist shelf respects Discover settings');
    library.home=initialHome;await render();
    assert.ok(!nodes(tree).some(n=>n.type===get('app/components/next-up.js').default),'Discover no longer renders episode tracking');
    assert.equal(nodes(tree).filter(n=>n.type===get('app/components/scene-hub.js').default).length,1,'Home has a single resume shelf');
    assert.deepEqual(homeOrder(), initialHome.sections.filter(id=>id!=='tonight').slice(0, 2), 'collapsed Discover respects saved order');
    library.home = { ...initialHome, sections: ['tonight', 'popular', 'leaving', 'arrivals', 'personal'] };
    await render();
    assert.deepEqual(homeOrder(), ['popular', 'leaving'], 'moving a secondary section to the top makes it visible immediately');
    const HomeSettings = get('app/components/home-settings.js').default;
    const settings = HomeSettings({ value: library.home, onChange: fields => { library.home = { ...library.home, ...fields }; } });
    nodes(settings).find(n => n.props?.['aria-label'] === 'Move Popular on your services up').props.onClick();
    await render();
    assert.deepEqual(homeOrder(), ['popular', 'leaving'], 'settings move buttons update the rendered order');
    node(n => n.type === 'button' && n.props.children === 'More to explore').props.onClick(); await render();
    assert.deepEqual(homeOrder(), library.home.sections.filter(id=>id!=='tonight'), 'expanded Discover preserves the complete saved order');
    assert.deepEqual(node(n => n.type === get('app/components/discover-variety.js').DiscoverVariety).props.order, homeOrder(), 'duplicate-title priority follows the rendered order');
    node(n => n.type === 'button' && n.props.children === 'Show fewer sections').props.onClick();
    library.home = { ...library.home, hidden: ['popular', 'leaving'] }; halloweenActive = false; await render();
    assert.deepEqual(homeOrder(), ['arrivals', 'personal'], 'hidden and unavailable seasonal rows do not occupy the first four slots');
    assert.ok(!nodes(tree).some(n => n.type === 'button' && n.props.children === 'More to explore'), 'no empty expansion when at most two sections are available');
    library.home = initialHome; halloweenActive = true; await render();
    await choose('netflix');
    node(n=>n.type==='button'&&n.props.children==='More to explore').props.onClick(); await render();
    for (const filename of ['for-you', 'service-activity', 'tonight', 'discover']) {
      const Component = get('app/components/' + filename + '.js').default;
      const sections = nodes(tree).filter(n => n.type === Component);
      assert.ok(sections.length, filename + ' section is present');
      for (const section of sections) assert.deepEqual(section.props.selected, ['netflix'], filename);
    }
    navigate('Films'); await render(); await openFilters();
    assert.equal(service().props.value, 'netflix', 'navigation preserves the global selection');
    let request = new URL(calls.findLast(u => u.startsWith('/api/browse?')), 'https://fixture.invalid');
    assert.equal(request.searchParams.get('services'), 'netflix');
    assert.equal(request.searchParams.get('kind'), 'movie');
    assert.equal(library.selected.length, 2, 'temporary filter never changes saved services');
    const before = calls.length;
    extra().props.onChange({...extra().props.value, yearFrom: 2020}); await render();
    drawer().props.onClose(); await render(); await openFilters();
    assert.equal(extra().props.value.yearFrom, null, 'closing discards edits');
    assert.equal(calls.length, before);
    let release;
    waitForBrowse = new Promise(resolve => {release = resolve;});
    extra().props.onChange({...extra().props.value, yearFrom: 2020}); await render();
    await apply();
    const loading = () => nodes(tree).some(n => n.type === get('app/components/catalogue-cards.js').Skeletons);
    assert.ok(loading(), 'the sheet closes before the server responds');
    assert.ok(calls.at(-1).includes('yearFrom=2020'));
    release(); await new Promise(resolve => setImmediate(resolve)); await render();
    assert.ok(!loading() && !drawer());
    node(n => n.props?.['aria-label'] === 'Remove From 2020').props.onClick(); await render();
    assert.ok(!calls.at(-1).includes('yearFrom='));
    assert.ok(calls.at(-1).includes('services=netflix'), 'a chip removes one filter');
    await choose('disney');
    request = new URL(calls.findLast(u => u.startsWith('/api/browse?')), 'https://fixture.invalid');
    assert.equal(request.searchParams.get('services'), 'disney', 'service changes refetch the catalogue');
    navigate('TV series'); await render();
    request = new URL(calls.findLast(u => u.startsWith('/api/browse?')), 'https://fixture.invalid');
    assert.equal(request.searchParams.get('services'), 'disney'); assert.equal(request.searchParams.get('kind'), 'tv');
    navigate('Upcoming'); await render();
    const upcoming = node(n => n.props?.filters && n.props?.onFilters && n.props?.serviceFilter);
    assert.equal(upcoming.props.filters.provider, 'disney'); assert.deepEqual(upcoming.props.selected, ['disney']);
    node(n => n.props?.id === 'search').props.onChange({ target: { value: 'fixture' } }); await render();
    await node(n => n.type === 'form' && n.props.role === 'search').props.onSubmit({ preventDefault() {} }); await render();
    const results = node(n => n.type === get('app/components/search-results.js').default);
    await openFilters(); await apply();
    assert.deepEqual(results.props.selected, ['disney']);
    assert.ok(results.props.titles.length, 'search has available fixtures');
    assert.ok(results.props.titles.every(t=>t.offers.some(o=>o.key==='disney'&&['sub','free'].includes(o.type))), 'search includes only the selected service');
    const tabs = get('lib/tab-memory.js');
    assert.equal(tabs.readTabs(account.id).provider, 'disney', 'refresh restores the selected service');
    assert.equal(tabs.readTabs('another-account').provider, 'mine', 'filter state is account scoped');
    node(n => n.props?.id === 'search').props.onChange({ target: { value: 'short horror films' } }); await render();
    await node(n => n.type === 'form' && n.props.role === 'search').props.onSubmit({ preventDefault() {} }); await render();
    library.selected = ['netflix']; await render();
    assert.equal(new URL(searchCalls.at(-1),'https://fixture.invalid').searchParams.get('services'),'netflix','natural queries automatically rerun when selected services change');
    await openFilters();
    assert.equal(service().props.value, 'mine', 'removing the filtered service resets safely');
    library.selected = ['netflix', 'disney']; await choose('netflix');
    await choose('mine'); await openFilters(); assert.equal(service().props.value, 'mine'); await apply();
    navigate('Watchlist'); await render();
    const Cards = get('app/components/catalogue-cards.js').TitleCard;
    assert.equal(nodes(tree).filter(n => n.type === Cards).length, library.saved.length, 'default retains all saved history');
    await choose('netflix');
    const savedCards = nodes(tree).filter(n => n.type === Cards);
    assert.ok(savedCards.length > 0);
    assert.ok(savedCards.every(n => n.props.title.offers.some(o => o.key === 'netflix' && ['sub', 'free'].includes(o.type))));
    node(n => n.type === 'button' && n.props.children === 'Clear all').props.onClick(); await render();
    await openFilters();
    assert.equal(service().props.value, 'mine', 'Clear all also resets the service scope');
    sessionStorage.setItem(tabs.tabMemoryKey(account.id), JSON.stringify({ view: 'films', provider: 'invalid', tabs: {} }));
    assert.equal(tabs.readTabs(account.id).provider, 'mine', 'unknown stored services are rejected');
    if (process.argv[3]) {
      await choose('netflix'); navigate('Films'); await render(); await openFilters();
      Object.assign(React, original);
      const markup = require('react-dom/server').renderToStaticMarkup(tree);
      fs.writeFileSync(process.argv[3], '<!doctype html><html data-theme="halloween"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app/globals.css?direct"><body>' + markup + '</body></html>');
    }
    console.log('PASS: service scope across Films/TV, search, discovery, Halloween and arrivals; refetch, navigation, refresh, account isolation, reset and saved-service preservation.');
  } finally { Object.assign(React, original); }
})().catch(error => { console.error(error); process.exitCode = 1; });
