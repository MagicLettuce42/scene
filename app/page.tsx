"use client";
import FilmProgress from "./components/film-progress";
import ProgressNotes, { type NoteHandle } from "./components/progress-notes";
import { MediaDetailsProvider } from "./components/media-details";
import { GameGuideProvider } from "./components/game-guide-access";
import { setClientRegion } from "../lib/region-client";
import { regionInfo, type Region } from "../lib/region";
import RegionSelect from "./components/region-select";
import { appliedFilters, defaultFilters, sortLabels, type BrowseFilters } from "../lib/browse-filters";
import MotionDrawer from "./components/motion-drawer";
import SceneMotion from "./components/scene-motion";
import WatchlistToolbar from "./components/watchlist-toolbar";
import SelectControl from "./components/select-control";
import { AppUpdateNotice } from "./components/app-updates";
import {DiscoverVariety} from "./components/discover-variety";
import SearchSuggestions from "./components/search-suggestions";
import FranchiseGuide, { FranchiseLinks } from "./components/franchise-guide";
import { franchiseFor } from "../lib/franchises";
import { MoodGrid, ServicePicks } from "./components/search-explore";
import PersonalCollections from "./components/personal-collections";
import { useAvailabilityClock } from "./components/use-availability-clock";
import {titleKey} from "../lib/library-state";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import SectionBoundary from "./components/section-boundary";
import FilterPresets from "./components/filter-presets";
import type { FilterPreset } from "../lib/filter-presets";
import { FeedbackForm, FeedbackInbox } from "./components/product-feedback";
import QualityMonitor from "./components/quality-monitor";
import { PerformanceSharing, usePrivacyConsent } from "./components/privacy-consent";
import TasteSetup from "./components/taste-setup";
const TasteProfile = lazy(() => import("./components/taste-profile"));
const MediaShelf = lazy(() => import("./components/media-shelves"));
const MangaView = lazy(() => import("./components/manga"));
const Gaming = lazy(() => import("./components/gaming"));
import type { Game, GameStatus } from "../lib/gaming";
import Discover from "./components/discover";
import { useHalloween } from "./components/seasonal";
import { effectiveTheme } from "../lib/seasonal";
import { useMobileViewport } from "../lib/use-mobile-viewport";
import ServiceActivity from "./components/service-activity";
import ForYou from "./components/for-you";
const Upcoming = lazy(() => import("./components/upcoming"));
import ReleaseBadge from "./components/release-badge";
import WatchlistTools from "./components/watchlist-tools";
import {
  watchlistAvailability,
  availabilityLabels,
  cleanAvailabilityFilter,
  type AvailabilityFilter,
} from "../lib/watchlist-availability";
import { RemindersProvider, ReminderButton } from "./components/release-reminders";
import { defaultUpcoming, cleanUpcomingFilters, type UpcomingFilters } from "../lib/upcoming";
import EpisodeCalendar from "./components/episode-calendar";
import PersonalReview from "./components/personal-review";
import ExtraFilterFields from "./components/extra-filters";
import { loadBrowseBatches, mergeBrowseTitles } from "../lib/browse-loading";
import {
  noExtraFilters,
  extraParams,
  matchesExtra,
  parseExtraFilters,
  type ExtraFilters,
} from "../lib/catalogue-filters";
import Tonight from "./components/tonight";
import SceneAccess, { useAccount } from "./components/scene-access";
const ReleaseManager = lazy(() => import("./components/release-manager"));
import SearchResults from "./components/search-results";
const PeopleExplorer = lazy(() => import("./components/people-explorer"));
const PeopleFollowing = lazy(() => import("./components/people-following"));
import ViewingStats from "./components/viewing-stats";
import type { Person } from "../lib/people";
const AccountPanel = lazy(() => import("./components/account-panel"));
import Welcome from "./components/welcome";
import ProfileAvatar from "./components/profile-avatar";
const SharedWatchlists = lazy(() => import("./components/shared-watchlists"));
import ShareTitle from "./components/share-title";
import TitleSynopsis from "./components/title-synopsis";
import { SpoilerSettings } from "./components/spoiler-content";
import SeriesGuide from "./components/series-guide";
import SceneWordmark from "./components/scene-wordmark";
import SceneHub from "./components/scene-hub";
import SceneNavigation, {BrowseLinks, type Surface} from "./components/scene-navigation";
import WeeklyDigest from "./components/weekly-digest";
import UpdatesInbox, { useSceneUpdates } from "./components/updates-inbox";
import ScreenshotSearch from "./components/screenshot-search";
import { SearchIdeas, ReadingAndGames } from "./components/search-ideas";
import { discoveryQuery } from "../lib/discovery-queries";
import { parseSearchIntent } from "../lib/search-intent";

import EpisodeTracker from "./components/episode-tracker";
import NextUp from "./components/next-up";
import SyncStatus from "./components/sync-status";
import { useLibrarySync } from "../lib/use-library-sync";
import { defaultTheme } from "../lib/themes";
import { sceneFetch } from "../lib/auth/client";
import { sessionBoundary } from "../lib/auth/session-boundary";
import WatchOptions from "./components/watch-options";
import SubscriptionSummary from "./components/subscription-summary";
import ServiceScope from "./components/service-scope";
import { mergeViewingOffers } from "../lib/viewing-options";
import TitleHero from "./components/title-hero";
import TitleExtrasPanel from "./components/title-extras";
import { ServiceMark, myOffers, TitleCard, FeedbackButtons, Skeletons } from "./components/catalogue-cards";
import { availabilityCorrection, correctedOffers } from "../lib/availability-corrections";
import { cachedJSON, readCache, writeCache } from "../lib/client-cache";
import { streamSearch } from "../lib/search-client";
import { findFeedback, visibleSuggestions, type Feedback, type FeedbackAction } from "../lib/preferences";
import { availableView, readTabs, tabMemoryKey, type View, type TabSnapshot } from "../lib/tab-memory";
import {
  Gamepad2,
  ChevronDown,
  ChevronRight,
  Ellipsis,
  Star,
  Search,
  Bookmark,
  Plus,
  Check,
  X,
  ArrowUpRight,
  ArrowRight,
  ArrowDownWideNarrow,
  SlidersHorizontal,
  Film,
  Clapperboard,
  Compass,
  MonitorPlay,
  Tv,
  Globe2,
  Info,
  RotateCcw,
  Shuffle,
  LoaderCircle,
  RefreshCw,
  CalendarDays,
  Layers,
} from "lucide-react";
import {
  titles, servicesForRegion, titleForRegion, titleEndpoint,
  services,
  availabilityUrl,
  filterTitles,
  safeUrl,
  sameTitle,
  type Title,
  type Offer,
} from "../lib/catalogue";
type BrowsePage = {
  key: string;
  titles: Title[];
  page: number;
  hasMore: boolean;
  capped: boolean;
  genres: string[];
  message: string | null;
};
export default function Home() {
  return (
    <SceneAccess>
      <RegionalCatalogue />
    </SceneAccess>
  );
}
function RegionalCatalogue() {
  const account = useAccount();
  const library = useLibrarySync(account);
  const [regionDestination, setRegionDestination] = useState<"services" | "account" | null>(null);
  setClientRegion(library.region);
  useEffect(() => {
    if (!library.loaded || !library.autoAvailability) return;
    const pending = library.saved.filter(t => !t.checked);
    if (!pending.length) return;
    const controller = new AbortController();
    void (async () => {
      for (let i = 0; i < pending.length && !controller.signal.aborted; i += 6) {
        try {
          const r = await sceneFetch("/api/library/refresh", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: pending.slice(i, i + 6).map(t => t.id) }), signal: controller.signal }, account.id);
          if (!r.ok) break;
          const data = await r.json() as { titles: Title[] };
          if (!controller.signal.aborted) library.refreshTitles(data.titles);
        } catch { break; }
      }
    })();
    return () => controller.abort();
  }, [account.id, library.loaded, library.region, library.autoAvailability]);
  return (
    <RemindersProvider key={account.id + ":" + library.region}>
      <GameGuideProvider library={library}>
        <Catalogue library={library} regionDestination={regionDestination}
          onRegionChange={(value, destination = "services") => {
            if (value !== library.region) {
              setRegionDestination(destination);
              library.setRegion(value);
            }
          }}
        />
      </GameGuideProvider>
    </RemindersProvider>
  );
}
function Catalogue({ library, regionDestination, onRegionChange }: {
  library: ReturnType<typeof useLibrarySync>;
  regionDestination: "account" | "services" | null;
  onRegionChange: (value: Region, destination?: "account" | "services") => void;
}) {
  useMobileViewport();
  const privacyConsent = usePrivacyConsent();
  const account = useAccount(),
    tabsStorageKey = tabMemoryKey(account.id);
  const [activeCollection,setActiveCollection]=useState("");
  const [searchFocused,setSearchFocused]=useState(false);
  const updates = useSceneUpdates(account.id,library.saved,library.selected,library.region);
  const [searchInfo,setSearchInfo]=useState<{suggestion?:string|null;interpretation?:string;emptyReason?:string}>({});
  const [movieNightEntry,setMovieNightEntry]=useState(false);
  const [mangaInitialTab,setMangaInitialTab]=useState<"explore"|"mine">("explore");
  const [spotlightKey,setSpotlightKey]=useState("");
  const [surface,setSurface]=useState<Surface>(null);
  const contentRef = useRef<HTMLElement>(null);
  const [searchScope,setSearchScope]=useState<"all"|"movie"|"series"|"games"|"manga">("all");
  const searchRegion = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!searchFocused) return;
    // iOS may blur a search field with no relatedTarget before delivering the
    // row's click. Dismiss only on an interaction outside the whole region.
    const dismissOutside = (event: Event) => {
      if (event.target instanceof Node && !searchRegion.current?.contains(event.target)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener("pointerdown", dismissOutside, true);
    document.addEventListener("focusin", dismissOutside, true);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside, true);
      document.removeEventListener("focusin", dismissOutside, true);
    };
  }, [searchFocused]);
  const [availability, setAvailability] = useState<AvailabilityFilter>("all");
  const [upcomingFilters, setUpcomingFilters] = useState<UpcomingFilters>(defaultUpcoming);
  const [setup, setSetup] = useState(false),
    [sharedToken, setSharedToken] = useState("");
  const [requestedView, setView] = useState<View>("discover"),
    [query, setQuery] = useState(""),
    [submitted, setSubmitted] = useState("");
  const [guideOpen, setGuideOpen] = useState(false);
  const franchise = searchScope === "all" ? franchiseFor(submitted) : undefined;
  const guide = guideOpen && franchise;
  const discovery = discoveryQuery(submitted);
  const curated = discovery && discovery.type !== "screen" ? discovery : null;
  useEffect(()=>{if(!library.gamingEnabled && searchScope==="games")setSearchScope("all");},[library.gamingEnabled,searchScope]);
  const [searchPage, setSearchPage] = useState(1), [searchHasMore, setSearchHasMore] = useState(false),
    [searchMoreBusy, setSearchMoreBusy] = useState(false), [searchMoreError, setSearchMoreError] = useState("");
  const [searchPeople, setSearchPeople] = useState<Person[]>([]),
    [searchPeopleHasMore, setSearchPeopleHasMore] = useState(false),
    [searchPeopleMessage, setSearchPeopleMessage] = useState("");
  const [results, setResults] = useState<Title[]>(titles.map(t => titleForRegion(t, library.region))),
    [searching, setSearching] = useState(false),
    [searchChecking, setSearchChecking] = useState(false),
    [searchError, setSearchError] = useState("");
  const country = regionInfo(library.region);
  const regionalServices = servicesForRegion(library.region);
  const halloween = useHalloween();
  const { saved, selected, feedback, ready } = library;
  const [provider, setProvider] = useState("mine");
  const activeProvider = selected.includes(provider) ? provider : "mine";
  const activeServices = useMemo(
    () => activeProvider === "mine" ? selected : [activeProvider],
    [activeProvider, selected],
  );
  const serviceName = services.find((s) => s.key === activeProvider)?.name;
  const serviceScope = serviceName || "your services";
  useEffect(() => {
    if (library.loaded && provider !== "mine" && !selected.includes(provider)) setProvider("mine");
  }, [library.loaded, provider, selected]);
  const inSetup = ready && library.loaded && (!library.onboarded || setup);
  const view = availableView(requestedView, library.gamingEnabled);
  useEffect(() => {
    if (library.loaded && requestedView === "gaming" && !library.gamingEnabled) {
      setView("discover");
      viewRef.current = "discover";
      setSubmitted("");
      setQuery("");
    }
  }, [library.loaded, requestedView, library.gamingEnabled]);
  useEffect(() => {
    if (!inSetup) document.documentElement.dataset.theme = effectiveTheme(library.theme, library.seasonal);
  }, [library.theme, library.seasonal, halloween, inSetup]);
  useEffect(
    () => () => {
      document.documentElement.dataset.theme = effectiveTheme(defaultTheme);
    },
    [],
  );
  const [genre, setGenre] = useState("all"),
    [sort, setSort] = useState("recommended"),
    [extra, setExtra] = useState<ExtraFilters>(noExtraFilters);
  const offer = "all";
  const [pendingFilters, setPendingFilters] = useState<BrowseFilters | null>(null);
  // A saved service can be removed in Manage while the filter sheet is open.
  const filterDraft = pendingFilters && pendingFilters.provider !== "mine" && !selected.includes(pendingFilters.provider)
    ? { ...pendingFilters, provider: "mine" } : pendingFilters;
  const showFilters = filterDraft !== null;
  const resultBar = useRef<HTMLDivElement>(null);
  const filterButton = useRef<HTMLButtonElement>(null);
  const [filterError, setFilterError] = useState("");
  const [detail, setDetail] = useState<Title | null>(null),
    [detailBusy, setDetailBusy] = useState(false),
    [detailError, setDetailError] = useState("");
  const [dialog, setDialog] = useState<
      "services" | "about" | "title" | "account" | "releases" | "people" | "feedback" | "updates" | null
    >(regionDestination),
    [toast, setToastText] = useState(""),
    [toastWarning, setToastWarning] = useState(false),
    [live, setLive] = useState(false),
    [feed, setFeed] = useState("tvmaze"),
    [canLoadDirect, setCanLoadDirect] = useState(false);
  function setToast(message: string, warning = false) {
    setToastText(message);
    setToastWarning(warning);
  }
  const [accountSection, setAccountSection] = useState<string | null>(regionDestination === "account" ? "settings-region" : null);
  const [person, setPerson] = useState<Person | null>(null),
    [peopleQuery, setPeopleQuery] = useState("");
  const [peopleView,setPeopleView]=useState<"search"|"following">("search");
  function openPerson(value: Person | null, initialQuery = "", initialView: "search"|"following" = "search") {
    setPeopleView(initialView);
    setPeopleQuery(initialQuery);
    setPerson(value);
    setDialog("people");
  }
  const [directOffers, setDirectOffers] = useState<Offer[] | null>(null),
    [directBusy, setDirectBusy] = useState(false),
    [directMessage, setDirectMessage] = useState("");
  const [browse, setBrowse] = useState<BrowsePage>({
      key: "",
      titles: [],
      page: 0,
      hasMore: false,
      capped: false,
      genres: [],
      message: null,
    }),
    [browseBusy, setBrowseBusy] = useState(false),
    [browseError, setBrowseError] = useState(""),
    [browseRetryPage, setBrowseRetryPage] = useState(1);
  const [undoFeedback, setUndoFeedback] = useState<{
      title: Title;
      previous: Feedback | undefined;
      action: FeedbackAction;
    } | null>(null),
    [hideWatched, setHideWatched] = useState(true),
    [watchlistTab, setWatchlistTab] = useState("saved"),
    [discoverGenres, setDiscoverGenres] = useState<string[]>([]);
  const applied: BrowseFilters = { provider: activeProvider, genre, sort, hideWatched, extra, availability };
  function setShowFilters(open: boolean) {
    setFilterError("");
    setPendingFilters(open ? applied : null);
  }
  const mergeDiscoverGenres = useCallback(
    (genres: string[]) =>
      setDiscoverGenres((previous) => {
        const merged = [...new Set([...previous, ...genres])].sort();
        return merged.join("|") === previous.join("|") ? previous : merged;
      }),
    [],
  );
  const tabMemory = useRef<Partial<Record<View, TabSnapshot>>>({}),
    restoreScroll = useRef<number | null>(null),
    viewRef = useRef<View>("discover");
  const startApplied = useRef(false),
    userNavigated = useRef(false);
  const browseAbort = useRef<AbortController | null>(null);
  const seriesNotes = useRef<NoteHandle>(null);
  const modal = useRef<HTMLDialogElement>(null),
    searchInput = useRef<HTMLInputElement>(null),
    searchAbort = useRef<AbortController | null>(null),
    detailRequest = useRef(0),
    resultHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const memory = readTabs(account.id);
    tabMemory.current = memory.tabs;
    startApplied.current = memory.restored;
    const remembered = memory.tabs[memory.view];
    setProvider(memory.provider);
    setView(memory.view);
    viewRef.current = memory.view;
    if (remembered) restoreTab(remembered);
    sceneFetch("/api/status")
      .then((r) => r.json())
      .then((v) => {
        const status = v as { live: boolean; source: string; directLinks: boolean };
        setLive(status.live === true);
        setFeed(status.source);
        setCanLoadDirect(status.directLinks === true);
      })
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (!library.loaded || startApplied.current) return;
    startApplied.current = true;
    if (!userNavigated.current) {
      const initialView = availableView(library.home.startView, library.gamingEnabled);
      setView(initialView);
      viewRef.current = initialView;
    }
  }, [library.loaded, library.home.startView, library.gamingEnabled]);
  useEffect(() => {
    if (
      new URLSearchParams(location.search).get("scene") === "updates" ||
      new URLSearchParams(location.search).get("scene") === "reminders" ||
      new URLSearchParams(location.search).get("scene") === "availability"
    ) {
      setDialog("updates");
      history.replaceState(null, "", location.pathname + location.hash);
    }
    const acceptLink = () => {
      const token = new URLSearchParams(location.hash.slice(1)).get("shared");
      if (token) {
        userNavigated.current = true;
        startApplied.current = true;
        setSharedToken(token);
        setSurface(null);
        setView("watchlist");
        viewRef.current = "watchlist";
        setWatchlistTab("shared");
        setQuery("");
        setSubmitted("");
        history.replaceState(null, "", location.pathname + location.search);
      }
    };
    acceptLink();
    window.addEventListener("hashchange", acceptLink);
    return () => window.removeEventListener("hashchange", acceptLink);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 4200);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    const el = modal.current;
    if (!el) return;
    if (dialog && !el.open) el.showModal();
    if (!dialog && el.open) el.close();
    if (!dialog) return;
    const top = window.scrollY;
    const body = document.body;
    body.style.position = "fixed";
    body.style.top = `-${top}px`;
    body.style.width = "100%";
    return () => {
      body.style.position = "";
      body.style.top = "";
      body.style.width = "";
      window.scrollTo({ top, behavior: "instant" });
    };
  }, [dialog]);
  useEffect(() => {
    if (!dialog) return;
    modal.current?.removeAttribute("data-scrolled");
    modal.current?.scrollTo({ top: 0, behavior: "instant" });
    const heading = modal.current?.querySelector<HTMLElement>("#dialog-title");
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  }, [dialog, person?.id, detail?.id]);
  useEffect(
    () => () => {
      searchAbort.current?.abort();
      browseAbort.current?.abort();
    },
    [],
  );
  const needsServices = ready && !selected.length;
  const browsing = (view === "films" || view === "series") && !submitted;
  const browseKey =
    browsing && ready && selected.length
      ? new URLSearchParams({
          kind: view === "films" ? "movie" : "tv",
          genre,
          offer,
          sort,
          ...extraParams(extra),
          mine: "1",
          services: [...activeServices].sort().join(","),
        }).toString()
      : "";
  async function loadBrowse(page = 1, append = false, key = browseKey, force = false) {
    if (!key) return;
    browseAbort.current?.abort();
    const controller = new AbortController();
    browseAbort.current = controller;
    setBrowseBusy(true);
    setBrowseError("");
    setBrowseRetryPage(page);
    if (!append)
      setBrowse((previous) => ({
        ...previous,
        key,
        titles: [],
        page: 0,
        hasMore: false,
        capped: false,
        message: null,
      }));
    try {
      await loadBrowseBatches({
        page,
        append,
        key,
        signal: controller.signal,
        force,
        request: cachedJSON,
        onAttempt: setBrowseRetryPage,
        onPage: (data, shouldAppend) => {
          setBrowse((previous) => {
            const merged = {
              ...data,
              key,
              titles: mergeBrowseTitles(
                shouldAppend && previous.key === key ? previous.titles : [],
                data.titles,
              ),
            };
            writeCache("browse:" + key, merged);
            return merged;
          });
        },
      });
    } catch (e) {
      if (!controller.signal.aborted)
        setBrowseError((e as Error).message || "The catalogue could not load. Please try again.");
    } finally {
      if (!controller.signal.aborted) setBrowseBusy(false);
    }
  }

  useEffect(() => {
    if (browseKey) {
      const cached = readCache<BrowsePage>("browse:" + browseKey);
      if (cached) {
        setBrowse(cached);
        setBrowseBusy(false);
        setBrowseError("");
        if (cached.page === 1 && cached.hasMore) void loadBrowse(2, true, browseKey);
      } else void loadBrowse(1, false, browseKey);
    } else {
      browseAbort.current?.abort();
      setBrowseBusy(false);
    }
    return () => browseAbort.current?.abort();
  }, [browseKey]);
  const isSaved = (t: Title) => saved.some((s) => sameTitle(s, t));
  function toggleSave(t: Title) {
    setUndoFeedback(null);
    library.clearUndo();
    const exists = isSaved(t);
    if (!exists && saved.length >= 300) {
      setToast("Your watchlist is full. Remove a title to add another.", true);
      return;
    }
    library.save(t, !exists);
    // Removing is one tap on a small bookmark, so it can be undone like watched/liked/hidden.
    setToast(exists ? `${t.name} removed from your watchlist` : `${t.name} added to your watchlist`);
  }
  function onEpisodes(title: Title, season: number, episodes: number[], value: boolean) {
    setUndoFeedback(null);
    library.episode(title, season, episodes, value);
    const label = episodes.length === 1 ? `${title.name} · S${season} E${episodes[0]}` : "Episodes";
    setToast(label + (value ? " marked watched" : " marked unwatched"));
  }
  useEffect(() => {
    if (library.undoNotice) setToast(library.undoNotice);
  }, [library.undoNotice]);
  function resetFilters(resetService = true) {
    if (resetService) setProvider("mine");
    setAvailability("all");
    restoreScroll.current = null;
    setGenre("all");
    setSort("recommended");
    setHideWatched(true);
    setExtra(noExtraFilters());
  }
  function restoreTab(t: TabSnapshot) {
    setSearchPage(t.searchPage || 1); setSearchHasMore(t.searchHasMore === true); setSearchMoreBusy(false); setSearchMoreError("");
    setSearchPeople(t.people || []);
    setSearchPeopleHasMore(t.peopleHasMore === true);
    setSearchPeopleMessage(t.peopleMessage || "");
    setAvailability(cleanAvailabilityFilter(t.availability));
    setUpcomingFilters(cleanUpcomingFilters(t.upcoming));
    setGenre(t.genre);
    setExtra(t.extra || noExtraFilters());
    setSort(t.sort);
    setQuery(t.query);
    setGuideOpen(false);
    setSubmitted(t.submitted);
    setResults(t.results);
    setSearchError(t.searchError || "");
    setShowFilters(false);
    setHideWatched(t.hideWatched);
    setWatchlistTab(t.watchlistTab);
    restoreScroll.current = t.scroll;
  }
  function snapshot(): TabSnapshot {
    return {
      searchPage, searchHasMore,
      people: searching || searchChecking ? [] : searchPeople,
      peopleHasMore: searchPeopleHasMore,
      peopleMessage: searchPeopleMessage,
      availability,
      upcoming: upcomingFilters,
      extra,
      genre,
      offer,
      sort,
      query,
      submitted: searching || searchChecking ? "" : submitted,
      results,
      searchError,
      showFilters: false,
      hideWatched,
      watchlistTab,
      scroll:
        document.body.style.position === "fixed"
          ? Math.abs(parseFloat(document.body.style.top) || 0)
          : window.scrollY,
    };
  }
  function rememberTab() {
    if (sessionBoundary().userId !== account.id || !ready || !startApplied.current) return;
    tabMemory.current[view] = snapshot();
    try {
      sessionStorage.setItem(
        tabsStorageKey,
        JSON.stringify({ view: viewRef.current, provider: activeProvider, tabs: tabMemory.current }),
      );
    } catch {}
  }
  function navigate(next: View) {
    if (sessionBoundary().userId !== account.id || (next === "gaming" && !library.gamingEnabled)) return;
    userNavigated.current = true;
    startApplied.current = true;
    rememberTab();
    searchAbort.current?.abort();
    setSearching(false); setSearchChecking(false); setSearchMoreBusy(false); setSearchMoreError("");
    setSurface(null);
    setSearchScope("all");
    setView(next);
    viewRef.current = next;
    const previous = tabMemory.current[next];
    if (previous) restoreTab(previous);
    else {
      setSearchPeople([]);
      setSearchPeopleHasMore(false);
      setSearchPeopleMessage("");
      setUpcomingFilters(defaultUpcoming());
      setSubmitted("");
      setQuery("");
      setResults(titles);
      setSearchPage(1); setSearchHasMore(false);
      setSearchError("");
      setShowFilters(false);
      setWatchlistTab("saved");
      resetFilters(false);
      restoreScroll.current = 0;
    }
    // Discover is the home destination, even when a search was saved in this tab.
    if (next === "discover") {
      clearSearch();
      setSearchFocused(false);
      restoreScroll.current = 0;
      window.scrollTo({ top: 0, behavior: "instant" });
    }
    try {
      sessionStorage.setItem(tabsStorageKey, JSON.stringify({ view: next, provider: activeProvider, tabs: tabMemory.current }));
    } catch {}
  }
  function openSurface(next: Surface) {
    if (next === "search" && (submitted || surface === "search")) {
      window.scrollTo({top:0,behavior:"instant"});
      searchInput.current?.focus();
      return;
    }
    navigate("discover");
    setSurface(next);
    setShowFilters(false);
  }
  function browseView(next: View) {
    navigate(next);
    clearSearch();
    if (next === "manga") setMangaInitialTab("explore");
    restoreScroll.current=0;
    window.scrollTo({top:0,behavior:"instant"});
  }
  function onFeedback(t: Title, action: FeedbackAction) {
    const previous = findFeedback(feedback, t);
    library.clearUndo();
    const finishingFilm = action === "watched" && library.filmPlaces.some(row => sameTitle(row.title, t));
    setUndoFeedback(finishingFilm ? null : { title: t, previous, action });
    const value = !previous?.[action];
    library.activity(t, {
      [action]: value,
      ...(action === "liked" && value ? { hidden: false } : {}),
      ...(action === "hidden" && value ? { liked: false } : {}),
    });
    setToast(
      previous?.[action]
        ? `${t.name}: ${action === "hidden" ? "restored" : "mark removed"}`
        : `${t.name}: ${action === "hidden" ? "hidden" : action === "liked" ? "liked" : "watched"}`,
    );
  }
  function undoLastFeedback() {
    if (library.canUndo) {
      setToast(library.undoLastChange() ? "Undo queued · syncing with your account" : "Undo is no longer available");
      return;
    }
    if (!undoFeedback) return;
    const { title, previous, action } = undoFeedback;
    library.activity(title, {
      [action]: Boolean(previous?.[action]),
      ...(action === "liked" ? { hidden: Boolean(previous?.hidden) } : {}),
      ...(action === "hidden" ? { liked: Boolean(previous?.liked) } : {}),
    });
    setUndoFeedback(null);
    setToast("Change undone");
  }
  useEffect(() => {
    if (!ready) return;
    rememberTab();
    const save = () => {
      if (!document.body.style.position) rememberTab();
    };
    window.addEventListener("pagehide", save);
    let timer: ReturnType<typeof setTimeout>;
    const scroll = () => {
      clearTimeout(timer);
      timer = setTimeout(save, 200);
    };
    window.addEventListener("scroll", scroll, { passive: true });
    return () => {
      window.removeEventListener("pagehide", save);
      window.removeEventListener("scroll", scroll);
      clearTimeout(timer);
    };
  }, [
    view,
    ready,
    genre,
    offer,
    sort,
    extra,
    query,
    submitted,
    results,
    hideWatched,
    watchlistTab,
    upcomingFilters,
    availability,
    activeProvider,
    searchPage, searchHasMore,
    searchPeople,
    searchPeopleHasMore,
    searchPeopleMessage,
  ]);
  useEffect(() => {
    if (!ready || restoreScroll.current === null) return;
    const restore = () => {
      const target = restoreScroll.current;
      if (target === null) return;
      window.scrollTo({ top: target, behavior: "instant" });
      if (document.documentElement.scrollHeight - window.innerHeight >= target) restoreScroll.current = null;
    };
    const frame = requestAnimationFrame(restore),
      observer = new ResizeObserver(restore);
    observer.observe(document.body);
    const cancel = () => {
      restoreScroll.current = null;
    };
    window.addEventListener("touchstart", cancel, { passive: true });
    window.addEventListener("wheel", cancel, { passive: true });
    window.addEventListener("keydown", cancel);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("touchstart", cancel);
      window.removeEventListener("wheel", cancel);
      window.removeEventListener("keydown", cancel);
    };
  }, [view, ready, browse, results]);

  const naturalServiceScope = [...activeServices].sort().join(",");
  const previousNaturalSearch = useRef({ query: "", services: "" });
  useEffect(() => {
    const previous = previousNaturalSearch.current;
    previousNaturalSearch.current = { query: submitted, services: naturalServiceScope };
    if (submitted && (parseSearchIntent(submitted) || discoveryQuery(submitted)?.type === "screen") && previous.query === submitted && previous.services !== naturalServiceScope)
      void search(undefined, submitted, false, true);
  }, [submitted, naturalServiceScope]);

  async function search(e?: React.FormEvent, searchText = query, showGuide = false, retainGenre = false) {
    e?.preventDefault();
    userNavigated.current = true;
    startApplied.current = true;
    searchInput.current?.blur();
    setSearchFocused(false);
    const q = searchText.trim();
    if(q.length>=2)try{const key='scene.recent-searches.'+account.id;const old=JSON.parse(sessionStorage.getItem(key)||'[]');sessionStorage.setItem(key,JSON.stringify([q,...(Array.isArray(old)?old:[]).filter((x:unknown)=>typeof x==='string'&&x.toLowerCase()!==q.toLowerCase())].slice(0,6)));}catch{}

    if (q.length < 2) {
      searchInput.current?.focus();
      return;
    }
    browseAbort.current?.abort();
    searchAbort.current?.abort();
    const controller = new AbortController();
    searchAbort.current = controller;
    setSearching(true);
    setSearchChecking(true);
    setResults([]);
    setSearchInfo({});
    setSearchPage(1); setSearchHasMore(false); setSearchMoreBusy(false); setSearchMoreError("");
    setSearchError("");
    setSearchPeople([]);
    setSearchPeopleHasMore(false);
    setSearchPeopleMessage("");
    if (!retainGenre && surface !== "search") setGenre("all");
    setGuideOpen(showGuide);
    setSubmitted(q);
    restoreScroll.current = null;
    const intent = discoveryQuery(q);
    if (intent) {
      setSearchScope("all");
      if (intent.type !== "screen") {
        setSearching(false);
        setSearchChecking(false);
        setShowFilters(false);
        window.scrollTo(0, 0);
        return;
      }
    }
    try {
      await streamSearch(`/api/search?q=${encodeURIComponent(q)}&services=${encodeURIComponent(activeServices.join(","))}&offer=all&scope=services&stream=1&page=1`, controller.signal, (data, complete) => {
        if (controller.signal.aborted) return;
        setSearching(false); setSearchChecking(!complete);
        setResults(data.titles);
        if(complete)setSearchInfo({suggestion:data.suggestion,interpretation:data.interpretation,emptyReason:data.emptyReason});
        setSearchPage(data.page || 1); setSearchHasMore(data.hasMore === true);
        setSearchPeople(data.people || []);
        setSearchPeopleHasMore(data.peopleHasMore === true);
        setSearchPeopleMessage(data.peopleMessage || "");
        setSearchError(data.message || "");
      });
    } catch (e) {
      if (!controller.signal.aborted && (e as Error).name !== "AbortError") {
        setSearchError(
          (e as Error).message || "Search could not finish. Please try again.",
        );
      }
    } finally {
      if (!controller.signal.aborted) {
        setSearching(false);
        setSearchChecking(false);
        resultHeading.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  }
  async function loadMoreSearch() {
    if (searchMoreBusy || searching || searchChecking || !submitted || !searchHasMore) return;
    searchAbort.current?.abort(); const controller = new AbortController(); searchAbort.current = controller;
    setSearchMoreBusy(true); setSearchMoreError("");
    try {
      await streamSearch(`/api/search?q=${encodeURIComponent(submitted)}&services=${encodeURIComponent(activeServices.join(","))}&offer=all&scope=services&stream=1&page=${searchPage + 1}`, controller.signal, (data, complete) => {
        if (controller.signal.aborted) return;
        setResults(old => mergeBrowseTitles(old, data.titles));
        if (complete) { setSearchPage(data.page || searchPage + 1); setSearchHasMore(data.hasMore === true); }
        if (data.message) setSearchError(data.message);
      }, Boolean(searchMoreError));
    } catch (e) { if (!controller.signal.aborted) setSearchMoreError((e as Error).message || "More titles could not load. Try again."); }
    finally { if (!controller.signal.aborted) setSearchMoreBusy(false); }
  }
  function clearSearch() {
    setSearchScope("all");
    setSearchInfo({});
    setSearchChecking(false);
    setSearchPage(1); setSearchHasMore(false); setSearchMoreBusy(false); setSearchMoreError("");
    setSearchPeople([]);
    setSearchPeopleHasMore(false);
    setSearchPeopleMessage("");
    searchAbort.current?.abort();
    setQuery("");
    setSubmitted("");
    setResults(titles);
    setSearching(false);
    setSearchError("");
  }
  async function openTitle(t: Title, refresh = false) {
    t = titleForRegion(t, library.region);
    setDirectOffers(null);
    setDirectBusy(false);
    setDirectMessage("");
    const endpoint = titleEndpoint(t);
    const backdrop = !t.backdrop && readCache<{ title: Title }>(endpoint)?.title?.backdrop;
    setDetail(backdrop ? { ...t, backdrop } : t);
    setDetailError("");
    setDialog("title");
    if (!refresh && modal.current) modal.current.scrollTop = 0;
    setDetailBusy(true);
    const seq = ++detailRequest.current;
    try {
      // Always revalidate when opened, including saved titles and cached search
      // results. The server deduplicates requests and reuses data under a minute old.
      const v = await cachedJSON<{ title: Title }>(`${endpoint}&refresh=1`, undefined, true);
      if (seq === detailRequest.current) {
        v.title = { ...v.title, id: t.id };
        writeCache(endpoint, v);
        setDetail(v.title);
        library.refreshTitles([v.title]);
        setResults((items) => items.map((x) => (x.id === t.id ? v.title : x)));
        setBrowse((previous) => ({
          ...previous,
          titles: previous.titles.map((x) => (x.id === t.id ? v.title : x)),
        }));
      }
    } catch {
      if (seq === detailRequest.current)
        setDetailError("Availability could not be refreshed. Try again or check directly with the provider.");
    } finally {
      if (seq === detailRequest.current) setDetailBusy(false);
    }
  }
  async function loadDirectLinks() {
    if (!detail || directBusy) return;
    const seq = detailRequest.current;
    setDirectBusy(true);
    setDirectMessage("");
    try {
      const r = await sceneFetch(titleEndpoint(detail, true));
      const data = (await r.json()) as { offers: Offer[]; error?: string };
      if (seq !== detailRequest.current) return;
      if (!r.ok) throw Error(data.error);
      if (myOffers(data.offers, activeServices).length) setDirectOffers(data.offers);
      else
        setDirectMessage(
          "No direct links for your services were returned. Use the standard watch options below.",
        );
    } catch (e) {
      if (seq === detailRequest.current)
        setDirectMessage(
          (e as Error).message ||
            "Direct links could not be loaded. Standard watch options are still available.",
        );
    } finally {
      if (seq === detailRequest.current) setDirectBusy(false);
    }
  }
  const correction = detail ? availabilityCorrection(detail) : undefined;
  const detailProgress = detail?.kind === "series"
    ? library.progressEntries.find(e => sameTitle(e.title, detail))?.progress
    : undefined;
  const maskStory = !!detail && library.spoilerFree && !findFeedback(feedback, detail)?.watched;
  const expiredListing = detail && (detailBusy || detailError) &&
    watchlistAvailability(detail, activeServices, new Date(), library.region) === "unchecked";
  const detailOffers = detail ? correctedOffers(detail, mergeViewingOffers(expiredListing ? [] : detail.offers, directOffers || [])) : [];
  const checkedDate = detail?.checked
      ? new Date(detail.checked).toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      : "";
  const kind = !submitted && view === "films" ? "movie" : !submitted && view === "series" ? "series" : "all",
    base =
      view === "watchlist" && !submitted
        ? watchlistTab === "saved"
          ? saved.filter(t => !activeCollection || !library.collections.some(c=>c.id===activeCollection) || library.collections.find(c=>c.id===activeCollection)?.members[titleKey(t)])
          : watchlistTab === "reviews"
            ? library.reviews.map((r) => r.title)
            : feedback
                .filter((f) =>
                  watchlistTab === "liked" ? f.liked : watchlistTab === "watched" ? f.watched : f.hidden,
                )
                .map((f) => f.title)
        : browsing
          ? browse.key === browseKey
            ? browse.titles
            : []
          : results;
  const genres = useMemo(
    () =>
      view === "discover" && !submitted
        ? discoverGenres
        : browsing
          ? browse.genres
          : Array.from(new Set(base.flatMap((t) => t.genres))).sort(),
    [base, browsing, browse.genres, view, submitted, discoverGenres],
  );
  const availabilityTime = useAvailabilityClock(view === "watchlist" && !submitted);
  const matchingTitles = useCallback((filters: BrowseFilters) => {
    const { provider, genre, hideWatched, availability, extra } = filters;
    const services = selected.includes(provider) ? [provider] : selected;
    const scoped =
      view === "watchlist" && !submitted
        ? base.filter(
            (t) =>
              (genre === "all" || t.genres.includes(genre)) &&
              (provider === "mine" || watchlistAvailability(t, services, availabilityTime, library.region) === "available") &&
              (watchlistTab !== "saved" ||
                availability === "all" ||
                watchlistAvailability(t, services, availabilityTime, library.region) === availability),
          )
        : filterTitles(base, { kind, genre, offer, provider: "all", mine: true, selected: services });
    return (
      view === "watchlist" && !submitted ? scoped : visibleSuggestions(scoped, feedback, !guide && hideWatched)
    ).filter((t) => matchesExtra(t, extra));
  }, [base, kind, offer, selected, view, submitted, feedback, guide, watchlistTab, availabilityTime, library.region]);
  const filtered = useMemo(() => {
    const a = matchingTitles({ provider: activeProvider, genre, sort, hideWatched, extra, availability });
    return browsing
      ? a
      : sort === "rating"
        ? a.sort((a, b) => (b.rating || 0) - (a.rating || 0))
        : sort === "az"
          ? a.sort((a, b) => a.name.localeCompare(b.name))
          : sort === "newest"
            ? a.sort((a, b) => (b.year || 0) - (a.year || 0))
            : a;
  }, [matchingTitles, activeProvider, genre, sort, hideWatched, extra, availability, browsing]);
  const catalogueLoading =
    !ready ||
    searching ||
    (browsing && selected.length > 0 && (browse.key !== browseKey || (browseBusy && browse.page === 0)));
  const upcoming = view === "upcoming" && !submitted,
    gaming = view === "gaming" && !submitted;
  const [gameResults, setGameResults] = useState<Game[]>([]);
  const [gameBusy, setGameBusy] = useState(false), [gameMode, setGameMode] = useState<"igdb" | "selected">("selected"),
    [gameMessage, setGameMessage] = useState(""), [gamePage, setGamePage] = useState(1), [gameHasMore, setGameHasMore] = useState(false);
  const gameAbort = useRef<AbortController | null>(null);
  async function loadGameSearch(q: string, page: number, append: boolean, force: boolean, controller: AbortController) {
    setGameBusy(true); setGameMessage("");
    const deadline = setTimeout(() => {
      if (!controller.signal.aborted) { controller.abort(); setGameBusy(false); setGameMessage("Games search is taking too long. Matches already loaded are kept; retry shortly."); }
    }, 20000);
    try {
      const data = await cachedJSON<import("../lib/gaming-state").GameSearchPage>(`/api/games?q=${encodeURIComponent(q)}&page=${page}`, controller.signal, force, value => value.mode === "igdb");
      if (controller.signal.aborted) return;
      setGameResults(previous => append ? [...new Map([...previous, ...data.games].map(game => [game.id, game])).values()] : data.games);
      setGamePage(data.page); setGameHasMore(data.hasMore); setGameMode(data.mode); setGameMessage(data.message || "");
    } catch (error) { if (!controller.signal.aborted && (error as Error).name !== "AbortError") setGameMessage("Games search could not connect. The matches already loaded are kept; try again shortly."); }
    finally { clearTimeout(deadline); if (!controller.signal.aborted) setGameBusy(false); }
  }
  function moreGames(retry = false) {
    if (gameBusy || !submitted || !library.gamingEnabled) return;
    gameAbort.current?.abort(); const controller = new AbortController(); gameAbort.current = controller;
    void loadGameSearch(submitted, retry ? 1 : gamePage + 1, !retry, retry, controller);
  }
  useEffect(() => {
    const controller = new AbortController(); gameAbort.current?.abort(); gameAbort.current = controller;
    setGameResults([]); setGamePage(1); setGameHasMore(false); setGameMessage(""); setGameMode("selected"); setGameBusy(false);
    if (library.gamingEnabled && submitted.length >= 2 && !discoveryQuery(submitted) && !parseSearchIntent(submitted)) {
      setGameBusy(true);
      void import("../lib/gaming").then(({ searchGames }) => {
        if (!controller.signal.aborted) { setGameResults(searchGames(submitted, true)); void loadGameSearch(submitted, 1, false, false, controller); }
      }).catch(() => { if (!controller.signal.aborted) void loadGameSearch(submitted, 1, false, false, controller); });
    }
    return () => controller.abort();
  }, [submitted, library.gamingEnabled]);
  function setGameStatus(id: string, status: GameStatus | null, snapshot?: Game) {
    setUndoFeedback(null);
    library.setGameStatus(id, status, snapshot || gameResults.find(game => game.id === id) || library.gameDetails[id]);
    setToast(
      status === "later"
        ? "Added to Play later"
        : status === "playing"
          ? "Marked as Playing"
          : status === "finished"
            ? "Marked as Finished"
            : "Removed from My games",
    );
  }
  const discovering = view === "discover" && !submitted;
  const watchlistScreen = view === "watchlist" && !submitted;
  const specialLibrary = watchlistScreen && ["shared", "watching", "calendar", "stats"].includes(watchlistTab);
  const filterContext = {
    service: serviceName, watchlist: watchlistScreen, saved: watchlistScreen && watchlistTab === "saved",
    serviceOnly: specialLibrary, series: browsing ? view === "series" : searchScope === "series",
  };
  const chips = appliedFilters(applied, filterContext);
  const hasFilters = chips.length > 0;
  const filterDescription = [
    view !== "watchlist" || activeProvider !== "mine" ? `Services: ${serviceScope}` : null,
    genre !== "all" ? `Genre: ${genre}` : null,
    view === "watchlist" && availability !== "all" ? `Availability: ${availabilityLabels[availability]}` : null,
    extra.runtimeMax ? `Up to ${extra.runtimeMax} minutes` : null,
    extra.yearFrom ? `From ${extra.yearFrom}` : null,
    extra.yearTo ? `Through ${extra.yearTo}` : null,
    extra.minRating ? `Rating ${extra.minRating}+` : null,
    extra.language ? `Language: ${extra.language}` : null,
    view !== "watchlist" && hideWatched ? "Watched titles hidden" : null,
  ].filter(Boolean).join(" · ");
  function changeFilters() {
    setSearchFocused(false);
    setShowFilters(true);
  }
  function returnToFilters(reveal = false) {
    requestAnimationFrame(() => {
      const trigger = filterButton.current ?? resultHeading.current;
      trigger?.focus({ preventScroll: true });
      if (reveal) (resultBar.current ?? trigger)?.scrollIntoView({ block: "nearest", behavior: "instant" });
    });
  }
  function updateFilters(next: BrowseFilters) {
    restoreScroll.current = null;
    setProvider(selected.includes(next.provider) ? next.provider : "mine");
    if (!specialLibrary) {
      setGenre(next.genre);
      setSort(next.sort);
      setExtra(next.extra);
      setHideWatched(next.hideWatched);
      if (filterContext.saved) setAvailability(next.availability);
    }
    setShowFilters(false);
    returnToFilters(true);
  }
  function applyExtraFilters(draft: BrowseFilters) {
    const parsed = parseExtraFilters(new URLSearchParams(extraParams(draft.extra)));
    if (!parsed) {
      setFilterError("Choose a From year no later than the To year.");
      return;
    }
    updateFilters({ ...draft, extra: parsed });
  }

  const [showMoreDiscover, setShowMoreDiscover] = useState(false);
  const homePage=discovering && !surface;
  const hubPage=discovering && (surface==="library" || surface==="calendar");
  const searchPageOpen = discovering && surface === "search";
  const exploreSearch = searchPageOpen && !query.trim();
  const homeFormats=library.home.formats;
  const visibleHomeSections = library.home.sections.filter(id=>{
    if(id==="tonight"||id==="watchlist"||library.home.hidden.includes(id))return false;
    if(id==="games")return library.gamingEnabled&&homeFormats.includes("game");
    if(id==="manga"||id==="reading")return homeFormats.includes("manga");
    if(id==="calendar")return homeFormats.includes("series");
    if(id==="rated"||id==="short"||id==="recent")return homeFormats.includes("movie");
    return homeFormats.includes("movie")||homeFormats.includes("series");
  });
  const displayedHomeSections = showMoreDiscover ? visibleHomeSections : visibleHomeSections.slice(0, 2);
  const halloweenHome = false;
  const serviceFilterEnabled = !curated && searchScope!=="manga" && searchScope!=="games" && !gaming && !(specialLibrary && ["shared", "stats"].includes(watchlistTab));
  const serviceFilter = (
    <label htmlFor="service-filter">
      Service
      <SelectControl
        id="service-filter"
        value={activeProvider}
        disabled={!ready || !selected.length}
        onChange={(e) => {
          restoreScroll.current = null;
          setProvider(e.target.value);
        }}
      >
        <option value="mine">My services</option>
        {services.filter((s) => selected.includes(s.key)).map((s) => (
          <option key={s.key} value={s.key}>{s.name}</option>
        ))}
      </SelectControl>
    </label>
  );
  const heading = submitted
    ? `Results for “${submitted}”`
    : view === "watchlist"
      ? "Your watchlist"
      : view === "films"
        ? `Films on ${serviceScope}`
        : view === "series"
          ? `Series on ${serviceScope}`
          : view === "upcoming"
            ? "Upcoming releases"
            : view === "gaming"
              ? "Your next game"
              : "Discover your next watch";

  const cardActions = {
    watchlist: view === "watchlist" && !submitted,
    selected: activeServices,
    offer: view === "watchlist" && !submitted ? "all" : offer,
    feedback,
    isSaved,
    onSave: toggleSave,
    onOpen: openTitle,
    onFeedback,
  };
  const scopedTracking = activeProvider === "mine"
    ? library.tracking
    : library.tracking.filter(item => watchlistAvailability(item.title, activeServices, availabilityTime, library.region) === "available");
  const excluded = [
    ...saved,
    ...feedback.filter((f) => f.watched || f.hidden || f.liked).map((f) => f.title),
    ...library.reviews.filter((r) => r.rating).map((r) => r.title),
    ...library.tracking.map((t) => t.title),
  ];
  const recommendationSignature = JSON.stringify([
    feedback.map((f) => [f.title.id, f.liked, f.hidden, f.watched]),
    library.reviews.map((r) => [r.title.id, r.rating]),
    saved.map((t) => t.id),
    library.tracking.map((t) => t.title.id),
  ]);
  const openCalendar = () => {
    browseView("watchlist");
    setWatchlistTab("calendar");
  };
  const watchlistGroups = [
      {
        id: "lists",
        label: "Lists",
        tabs: [
          ["saved", "Saved"],
          ["watching", "Watching"],
          ["shared", "Shared"],
        ],
      },
      {
        id: "history",
        label: "History",
        tabs: [
          ["reviews", "Ratings"],
          ["liked", "Liked"],
          ["watched", "Watched"],
          ["hidden", "Hidden"],
        ],
      },
      {
        id: "plan",
        label: "Dates & stats",
        tabs: [
          ["calendar", "Calendar"],
          ["stats", "Stats"],
        ],
      },
    ];
  const catalogueScreen = !watchlistScreen && !discovering && !upcoming && !gaming;
  const showCatalogueFilters = serviceFilterEnabled && !upcoming && !guide;
  function countResults(items: Title[]) {
    return submitted && (searchScope === "series" || searchScope === "movie")
      ? items.filter(t => t.kind === searchScope).length : items.length;
  }
  const resultCount = countResults(filtered);
  function editFilters(change: Partial<BrowseFilters>) {
    setFilterError("");
    setPendingFilters(current => current && { ...current, ...change });
  }
  const filterPanelId = watchlistScreen ? "watchlist-filters-panel" : "catalogue-filters";
  // Watchlist is local. Catalogue batches can change after Apply, so never
  // present the previous batch size as the result of a new server query.
  function countDraft(draft: BrowseFilters) {
    if (specialLibrary || discovering || catalogueLoading) return null;
    if (!watchlistScreen && (searchChecking || draft.provider !== activeProvider)) return null;
    if (browsing && (browseError || draft.genre !== genre || draft.sort !== sort ||
      (Object.keys(extra) as (keyof ExtraFilters)[]).some(key => draft.extra[key] !== extra[key]))) return null;
    return countResults(matchingTitles(draft));
  }
  const draftMatches = filterDraft && countDraft(filterDraft);
  const filterServices = regionalServices.filter(s => selected.includes(s.key));
  const filterControls = filterDraft && showCatalogueFilters && (
    <MotionDrawer
      id={filterPanelId}
      resultCount={draftMatches}
      onClose={() => { setShowFilters(false); returnToFilters(); }}
      onReset={() => editFilters(defaultFilters())}
      onApply={() => applyExtraFilters(filterDraft)}
    >
      <section className="filter-services" aria-labelledby="filter-services-title">
        <div className="filter-services-header">
          <h3 id="filter-services-title"><Layers size={19} aria-hidden="true" />My services</h3>
          <button type="button" className="text-button" aria-label="Manage my services"
            aria-haspopup="dialog" disabled={!ready} onClick={() => setDialog("services")}>
            Manage <ChevronRight size={15} aria-hidden="true" />
          </button>
        </div>
        {filterServices.length ? (
          <div className="filter-providers" role="group" aria-label="Search within">
            {[{ key: "mine", name: `All ${filterServices.length}` }, ...filterServices].map(service => {
              const active = service.key === filterDraft.provider;
              return (
                <button type="button" key={service.key} value={service.key} className="filter-button"
                  aria-pressed={active} onClick={() => editFilters({ provider: active ? "mine" : service.key })}>
                  {active && <Check size={15} aria-hidden="true" />}{service.name}
                </button>
              );
            })}
          </div>
        ) : <p className="fine-print">Choose a service in Manage to see film and TV picks.</p>}
      </section>
      {filterContext.saved && <label>Availability
        <SelectControl value={filterDraft.availability} data-set={filterDraft.availability !== "all"}
          onChange={e => editFilters({ availability: cleanAvailabilityFilter(e.target.value) })}>
          {Object.entries(availabilityLabels).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
        </SelectControl>
      </label>}
      {!specialLibrary && <>
        <ExtraFilterFields value={filterDraft.extra} onChange={extra => editFilters({ extra })} series={filterContext.series}
          genre={filterDraft.genre} genres={genres} onGenre={genre => editFilters({ genre })} />
        {!watchlistScreen && <label className="filters-switch">Hide watched titles
          <input type="checkbox" role="switch" checked={filterDraft.hideWatched}
            onChange={e => editFilters({ hideWatched: e.target.checked })} />
        </label>}
        {filterError && <p role="alert" className="error-notice">{filterError}</p>}
        <details className="filter-presets-menu">
          <summary>Saved filters</summary>
          <FilterPresets presets={library.filterPresets}
            current={{ view: (submitted ? "discover" : view) as FilterPreset["view"], provider: filterDraft.provider,
              genre: filterDraft.genre, sort: filterDraft.sort, hideWatched: filterDraft.hideWatched, extra: filterDraft.extra }}
            onSave={p => { library.setFilterPreset(p.id, p); setToast(`Saved filter “${p.name}”`); }}
            onRemove={id => library.setFilterPreset(id, null)}
            onApply={p => {
              navigate(p.view); setSubmitted(""); setQuery(""); setShowFilters(false);
              setProvider(selected.includes(p.provider) ? p.provider : "mine");
              setGenre(p.genre); setSort(p.sort); setHideWatched(p.hideWatched); setExtra(p.extra);
              setToast(`Applied “${p.name}”${p.provider !== "mine" && !selected.includes(p.provider) ? " using your current services" : ""}`);
            }} />
        </details>
      </>}
    </MotionDrawer>
  );
  const filterToggle = (
    <button ref={filterButton} type="button" className={`filter-button filters-toggle ${hasFilters || showFilters ? "active" : ""}`}
      aria-label={`Filters and services${hasFilters ? `, ${chips.length} active ${chips.length === 1 ? "filter" : "filters"}` : ""}`}
      title="Filters and services" aria-expanded={showFilters} aria-controls={filterPanelId}
      aria-haspopup="dialog" onClick={changeFilters}>
      <SlidersHorizontal size={20} aria-hidden="true" />
    </button>
  );
  const serviceControls = <ServiceScope selected={selected} provider={activeProvider} disabled={!ready}
    compact={discovering && halloween} history={watchlistScreen} onManage={() => setDialog("services")}
    onChange={value => { restoreScroll.current = null; setProvider(value); }}/>;
  const catalogueActions = (
            <div className="catalogue-actions">
              {submitted && (
                <button className="text-button" aria-label="Clear search" onClick={clearSearch}>
                  <X size={15} /><span className="discovery-action-label">Clear search</span>
                </button>
              )}
              {homePage && showCatalogueFilters && filterToggle}
              {!discovering && serviceFilterEnabled && !specialLibrary && !upcoming && !gaming && (
                <button
                  className="icon-button shuffle"
                  aria-label="Pick a title for me"
                  disabled={!filtered.length}
                  onClick={() => openTitle(filtered[Math.floor(Math.random() * filtered.length)])}
                >
                  <Shuffle size={18} />
                </button>
              )}
            </div>
  );
  if (inSetup)
    return (
      <Welcome
        name={account.name}
        selected={selected}
        region={library.region}
        theme={library.theme}
        gamingEnabled={library.gamingEnabled}
        onCancel={library.onboarded ? () => setSetup(false) : undefined}
        onComplete={(services, theme, gaming, region) => {
          library.completeSetup(services, theme, gaming, region);
          setSetup(false);
          if (sharedToken) {
            navigate("watchlist");
            setWatchlistTab("shared");
          } else navigate("films");
          setToast("Your Scene is ready.");
        }}
      />
    );
  const serviceOptions = (dialog === "account" || dialog === "services") && (
    <div className="service-options">
      {regionalServices.map((s) => (
        <label key={s.key} className={selected.includes(s.key) ? "chosen" : ""}>
          <ServiceMark serviceKey={s.key} />
          <span>
            {s.name}
            {s.key === "bbc" && <small>BBC One &amp; BBC Two</small>}
          </span>
          <input
            type="checkbox"
            checked={selected.includes(s.key)}
            onChange={() => library.service(s.key, !selected.includes(s.key))}
          />
        </label>
      ))}
    </div>
  );
  const likedTitles = dialog === "account" ? feedback.filter(f => f.liked).map(f => f.title) : [];
  return (
    <div data-title-style={library.home.titleStyle} className={`daylight-shell scene-app ${homePage?"scene-home-page":""}`}>
      <MediaDetailsProvider library={library}>
      <SceneMotion />
      <QualityMonitor userId={account.id} enabled={library.sharePerformance && library.loaded && privacyConsent.performance} />
      <SceneNavigation
        contentRef={contentRef}
        surface={surface}
        onSurface={openSurface}
        unreadCount={updates.unread}
        onUpdates={() => setDialog("updates")}
        view={view}
        submitted={Boolean(submitted)}
        gamingEnabled={library.gamingEnabled}
        ready={ready}
        savedCount={saved.length}
        identity={{ name: account.name, role: account.role, photo: library.avatar }}
        syncStatus={<SyncStatus {...library} compact />}
        onNavigate={browseView}
        onAccount={() => setDialog("account")}
        onProfile={() => {
          setAccountSection("settings-profile");
          setDialog("account");
        }}
      />
      <main
        ref={contentRef}
        id="main"
        className={`page compact-page density-${library.home.density} ${view === "films" || view === "series" ? "library-browse" : ""} ${halloweenHome ? "seasonal-home" : discovering && !halloween ? "screening-home" : ""} ${watchlistScreen ? "watchlist-page" : ""}`}
      >
        <AppUpdateNotice pending={library.pending} />
        {view==="manga"&&!submitted&&<Suspense fallback={<Skeletons count={6} label="Loading manga…" />}><MangaView initialTab={mangaInitialTab} collection={library.manga} onUpdate={library.updateManga} syncStatus={library.status} syncMessage={library.message}/></Suspense>}
        {(homePage||hubPage)&&ready&&<SectionBoundary section={surface||"home"}><SceneHub
          leaving={updates.rows.filter(r=>r.kind==="leaving"&&r.fresh)} readUpdate={id=>updates.mark([id])}
          library={library} surface={surface} onPick={setSpotlightKey} actions={cardActions} onEpisodes={onEpisodes}
          notice={message=>{setUndoFeedback(null);setToast(message);}} search={()=>openSurface("search")}
          watchlist={()=>{browseView("watchlist");setWatchlistTab("saved");}} episodes={openCalendar} upcoming={()=>browseView("upcoming")}
          settings={()=>{setAccountSection("settings-appearance");setDialog("account");}}
        /></SectionBoundary>}
        {!(view==="manga"&&!submitted)&&!hubPage&&<div>
        {!homePage&&!guide&&<section className={searchPageOpen ? "intro search-intro" : "intro"}>
          <h1 className="daylight-page-heading">
            {searchPageOpen || curated ? "Search" : browsing ? (view === "films" ? "Films" : "TV series") : heading}
          </h1>
          {!showCatalogueFilters&&library.theme!=="daylight"&&library.theme!=="midnight"&&<button className="daylight-theme-invite text-button" onClick={()=>library.setTheme("daylight")}>Try the new Daylight theme</button>}
          <div className={showCatalogueFilters ? "daylight-search-area search-with-filters" : "daylight-search-area"}>
            <div className="search-region" ref={searchRegion} onFocusCapture={()=>setSearchFocused(true)} onKeyDown={e=>{if(e.key==="Escape"){e.preventDefault();document.getElementById("search")?.focus();setSearchFocused(false);}}}>
          <form className="search-form" onSubmit={search} role="search">
            <label htmlFor="search" className="sr-only">
              {library.gamingEnabled
                ? "Search films, TV series, people, games and manga"
                : "Search films, TV series, people and manga"}
            </label>
            <Search size={21} />
            <input
              ref={searchInput}
              id="search"
              onKeyDown={e=>{if(e.key==="Escape")setSearchFocused(false);if(e.key==="ArrowDown"){const first=document.querySelector<HTMLButtonElement>("#search-suggestions button");if(first){e.preventDefault();first.focus();}}}}
              autoComplete="off"
              type="search"
              enterKeyHint="search"
              minLength={2}
              maxLength={100}
              placeholder={searchPageOpen ? "Titles, people or ideas" : library.gamingEnabled ? "Films, series, games and manga" : "Films, series and manga"}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (searchPageOpen && !e.target.value.trim()) setSearchScope("all");
              }}
            />
            <button type="submit" aria-label="Search" disabled={query.trim().length < 2}>
              {searching && searchScope!=="games" && searchScope!=="manga" ? <LoaderCircle className="spin" size={20} /> : <ArrowRight size={20} />}
            </button>
          </form>
          <SearchSuggestions query={query} accountId={account.id} selected={activeServices} active={searchFocused&&searchScope!=="manga"&&searchScope!=="games"} onChoose={t=>{setSearchFocused(false);openTitle(t);}} onSearch={q=>{setQuery(q);void search(undefined,q);}}/>
            </div>
            {showCatalogueFilters && filterToggle}
          </div>
          {curated && <div className="curated-controls">{catalogueActions}</div>}
          {!exploreSearch && !curated && <div className="daylight-catalogue-toolbar">
            <div className="daylight-type-tabs" role="group" aria-label="Title type">{([{id:"all",label:"All",view:"discover"},{id:"movie",label:"Films",view:"films"},{id:"series",label:"TV series",view:"series"},...(library.gamingEnabled?[{id:"games",label:"Games",view:"gaming"}]:[]),{id:"manga",label:"Manga",view:"manga"}] as const).map(t=>{
              const active=submitted||searchPageOpen?searchScope===t.id:view===t.view;
              return <button key={t.id} aria-pressed={active} className={active?"active":""} onClick={()=>{if(submitted||searchPageOpen)setSearchScope(t.id as typeof searchScope);else browseView(t.view as View);}}>{t.label}</button>;
            })}</div>
            {!searchPageOpen && !watchlistScreen && (
              <div className="daylight-toolbar-actions">
                {serviceFilterEnabled && !showCatalogueFilters && (
                  <button className="daylight-services-button" disabled={!ready} onClick={() => setDialog("services")}>
                    <Layers size={18} /><span>My services</span>
                  </button>
                )}
                {catalogueActions}
              </div>
            )}
          </div>}
        </section>}
        <section className="catalogue" aria-labelledby={guide ? undefined : "results-heading"}>
          {!guide && !watchlistScreen && <div className={submitted || browsing ? "sr-only" : halloweenHome ? "halloween-catalogue-heading" : "catalogue-heading"}>
            <div>
              <h2 ref={resultHeading} id="results-heading" tabIndex={-1}>
                {heading}
                {view === "watchlist" && !submitted && !specialLibrary && (
                  <span className="heading-count">{filtered.length}</span>
                )}
              </h2>
            </div>

          </div>}
          {watchlistScreen && <WatchlistToolbar
            tab={watchlistTab} onTab={setWatchlistTab} count={specialLibrary ? undefined : filtered.length} headingRef={resultHeading}
            groups={watchlistGroups} syncStatus={library.status} syncDetails={<SyncStatus {...library}/>}
            collectionName={library.collections.find(c=>c.id===activeCollection)?.name}
            collections={<PersonalCollections collections={library.collections} saved={saved} active={activeCollection} onSelect={setActiveCollection} disabled={!ready} onCreate={name=>setActiveCollection(library.createCollection(name))} onRename={library.renameCollection} onDelete={library.deleteCollection} onMember={library.collectionMember}/>}
            sort={<label className="watchlist-sort">Sort by<SelectControl value={sort} onChange={e=>setSort(e.target.value)}><option value="recommended">Relevance</option><option value="newest">Newest first</option><option value="az">Title A–Z</option><option value="rating">Highest rated</option></SelectControl></label>}
            settings={<><p className="fine-print">Your saved history includes unavailable titles. Service filters show subscription and free offers only.</p><WatchlistTools automatic={library.autoAvailability} onAutomatic={library.setAutoAvailability} titles={saved} value={availability} onChange={setAvailability} onRefresh={library.refreshTitles}/></>}
            canShuffle={!specialLibrary && filtered.length>0} onShuffle={()=>openTitle(filtered[Math.floor(Math.random()*filtered.length)])}
          />}
          {homePage && hasFilters && <div className="scene-home-filter">{catalogueActions}</div>}
          {!guide && !watchlistScreen && !catalogueScreen && !searchPageOpen && (!discovering || halloween) && serviceFilterEnabled && !upcoming && serviceControls}
          {filterControls}
          {showCatalogueFilters && hasFilters && (
            <div className="filter-chips" role="group" aria-label="Applied filters">
              {chips.map(chip => (
                <button key={chip.key} type="button" aria-label={`Remove ${chip.label}`}
                  onClick={() => updateFilters({ ...applied, ...chip.remove })}>
                  <span>{chip.label}<X size={15} aria-hidden="true" /></span>
                </button>
              ))}
              <button className="text-button" type="button" onClick={() => updateFilters(defaultFilters())}>Clear all</button>
            </div>
          )}
          {!guide && !curated && !specialLibrary && !upcoming && !gaming && !homePage && searchScope!=="manga" && searchScope!=="games" && (!discovering || hasFilters) && (
            <div className="results-bar" ref={resultBar}>
              <p role="status" aria-live="polite">
                {discovering ? "Filtered picks" : catalogueLoading ? (
                  <><LoaderCircle className="spin" size={16} aria-hidden="true" />{browsing ? "Loading catalogue…" : "Searching titles…"}</>
                ) : watchlistScreen
                  ? `Showing ${filtered.length} of ${base.length} ${watchlistTab === "saved" ? "saved titles" : "titles in this view"}`
                  : (browsing && browseError && !browse.page) || (submitted && searchError && !resultCount) ? "Results unavailable"
                  : `${resultCount} ${resultCount === 1 ? "title" : "titles"}${browsing ? " · " + serviceScope : ""}`}
                {submitted && searchScope === "all" && !catalogueLoading &&
                  ` · ${searchPeople.length} ${searchPeople.length === 1 ? "person" : "people"}${library.gamingEnabled ? ` · ${gameResults.length} ${gameResults.length === 1 ? "game" : "games"}` : ""}`}
                {browsing && browseBusy && browse.page > 0 ? " · Loading more…" : ""}
              </p>
              {!watchlistScreen && !discovering && !guide && (
                <label className="catalogue-sort">
                  <ArrowDownWideNarrow size={16} aria-hidden="true" />
                  {sort === "recommended" && !browsing ? "Relevance" : sortLabels[sort]}
                  <ChevronDown size={15} aria-hidden="true" />
                  <select value={sort} aria-label="Sort by" onChange={e => { restoreScroll.current = null; setSort(e.target.value); }}>
                    {Object.entries(sortLabels).map(([key, label]) => <option key={key} value={key}>
                      {key === "recommended" && !browsing ? "Relevance" : label}
                    </option>)}
                  </select>
                </label>
              )}
            </div>
          )}
          {browsing && !needsServices && ((browseError && filtered.length > 0) || browse.message) && (
            <div className="error-notice" role="alert">
              {browseError || browse.message}
              <button
                disabled={browseBusy}
                onClick={() => loadBrowse(browseRetryPage, browseRetryPage > 1, browseKey, true)}
              >
                Retry
              </button>
            </div>
          )}
          {searchError && !browsing && searchScope!=="manga" && searchScope!=="games" && (
            <div className="error-notice" role="alert">
              {searchError}
              <button onClick={() => search(undefined, submitted, false, true)}>Retry</button>
            </div>
          )}
          <SectionBoundary section={view + (submitted ? ":search" : "")}><Suspense fallback={<Skeletons count={6} label="Loading this section…" />}>
          {searchPageOpen ? (
            <div className="search-explore">
              {exploreSearch && <>
                {ready && <ScreenshotSearch key={account.id + library.region} gaming={library.gamingEnabled}
                  actions={cardActions} gameStatus={library.games} saved={saved} gameDetails={library.gameDetails}
                  playLater={game => setGameStatus(game.id, "later", game)} />}
                {ready && <SearchIdeas selected={activeServices} gaming={library.gamingEnabled} search={q=>{
                  setQuery(q);setSearchScope("all");setShowFilters(false);void search(undefined,q);
                }}/>}
                <BrowseLinks group="formats" view={view} gamingEnabled={library.gamingEnabled} onNavigate={browseView} />
                {needsServices ? (
                  <button className="text-button" onClick={() => setDialog("services")}>Choose services for film and TV picks</button>
                ) : ready && <>
                  <MoodGrid search={q => {
                    setQuery(q);
                    setSearchScope("all");
                    setShowFilters(false);
                    void search(undefined, q);
                  }} />
                  <ServicePicks
                    {...cardActions} reviews={library.reviews} extra={extra}
                    genre={genre} hideWatched={hideWatched} onGenres={mergeDiscoverGenres}
                  />
                </>}
              </>}
              {exploreSearch && ready && <FranchiseLinks open={q=>{
                setQuery(q);
                setSearchScope("all");
                setShowFilters(false);
                void search(undefined, q, true);
                window.scrollTo(0,0);
              }} />}
              <BrowseLinks group="shortcuts" view={view} gamingEnabled={library.gamingEnabled} onNavigate={browseView} />
            </div>
          ) : gaming && ready ? (
            <Gaming
              platforms={library.gamingPlatforms}
              onPlatform={library.setGamePlatform}
              collection={library.games}
              gameProgress={library.gameProgress}
              details={library.gameDetails}
              onStatus={setGameStatus}
            />
          ) : upcoming && ready ? (
            <Upcoming
              key={account.id}
              gaming={
                library.gamingEnabled
                  ? {
                      platforms: library.gamingPlatforms,
                      onPlatform: library.setGamePlatform,
                      collection: library.games,
                      details: library.gameDetails,
                      onStatus: setGameStatus,
                    }
                  : undefined
              }
              serviceFilter={serviceFilter}
              filters={{ ...upcomingFilters, provider: activeProvider }}
              onFilters={setUpcomingFilters}
              onServices={() => setDialog("services")}
              {...cardActions}
            />
          ) : curated ? (
            <ReadingAndGames key={submitted} query={curated} library={library} onStatus={setGameStatus}
              settings={()=>{setAccountSection("settings-gaming");setDialog("account")}}
              searchManga={q=>{setQuery(q);setSearchScope("manga");void search(undefined,q)}} />
          ) : guide ? (
            <FranchiseGuide key={guide.name} franchise={guide} library={library}
              titles={filtered} games={gameResults} selected={activeServices} open={openTitle}
              back={()=>{setGuideOpen(false);window.scrollTo(0,0);}}
              notice={message=>{setUndoFeedback(null);setToast(message);}}
              busy={catalogueLoading || searchChecking || searchMoreBusy || gameBusy}
              gameMessage={library.gamingEnabled ? gameMessage : ""}
              moreGames={library.gamingEnabled && gameHasMore ? ()=>moreGames() : undefined}
              moreTitles={searchHasMore ? loadMoreSearch : undefined} moreError={searchMoreError}
            />
          ) : submitted ? (<>
            {franchise && <FranchiseLinks only={franchise} open={()=>{setGuideOpen(true);window.scrollTo(0,0);}}/>}
            {searchScope!=="manga"&&<SearchResults
              query={submitted}
              searchFailed={!!searchError && searchScope !== "games"}
              onEditSearch={() => {
                const input = searchInput.current;
                input?.focus({ preventScroll: true });
                input?.select();
                input?.scrollIntoView({ block: "center", behavior: "instant" });
              }}
              matchedCount={results.filter(t=>searchScope==="all"||t.kind===searchScope).length} interpretation={searchInfo.interpretation} emptyReason={searchInfo.emptyReason} suggestion={searchInfo.suggestion} onSuggestion={q=>{setQuery(q);void search(undefined,q);}}
              mediaScope={searchScope}
              hasMore={searchScope!=="games" && searchHasMore} moreBusy={searchMoreBusy} moreError={searchMoreError} onLoadMore={loadMoreSearch}
              gameResults={!discovery && !parseSearchIntent(submitted) && library.gamingEnabled && (searchScope==="all" || searchScope==="games") ? gameResults : undefined}
              gameBusy={(searchScope === "all" || searchScope === "games") && gameBusy} gameMode={gameMode} gameMessage={gameMessage} gameHasMore={gameHasMore}
              onMoreGames={() => moreGames()} onRetryGames={() => moreGames(true)}
              gameCollection={library.games}
              onGameStatus={setGameStatus}
              titles={searchScope==="games" ? [] : searchScope==="all" ? filtered : filtered.filter(t=>t.kind===searchScope)}
              people={searchScope==="all" ? searchPeople : []}
              peopleHasMore={searchPeopleHasMore}
              peopleMessage={searchPeopleMessage}
              busy={searchScope!=="games" && catalogueLoading}
              checking={searchScope!=="games" && searchChecking}
              onPerson={(p) => openPerson(p, submitted)}
              onMorePeople={() => openPerson(null, submitted)}
              onServices={() => setDialog("services")}
              {...cardActions}
            />}
            {(searchScope==="manga"||searchScope==="all"&&!discovery&&!parseSearchIntent(submitted))&&<Suspense fallback={<Skeletons row count={6} label="Searching manga…" />}>
              <MangaView key={submitted} searchTerm={submitted} collection={library.manga} onUpdate={library.updateManga} syncStatus={library.status} syncMessage={library.message}/>
            </Suspense>}
          </>) : specialLibrary ? (
            watchlistTab === "stats" ? (
              <ViewingStats
                feedback={feedback}
                reviews={library.reviews}
                progressEntries={library.progressEntries}
                onOpen={openTitle}
              />
            ) : watchlistTab === "shared" ? (
              <SharedWatchlists startMovieNight={movieNightEntry}
                accountId={account.id}
                onOpen={openTitle}
                inviteToken={sharedToken}
                onDismissInvite={() => setSharedToken("")}
              />
            ) : watchlistTab === "calendar" ? (
              <EpisodeCalendar spoilerFree={library.spoilerFree} items={scopedTracking} onOpen={openTitle} onEpisodes={onEpisodes} />
            ) : (
              <NextUp spoilerFree={library.spoilerFree} items={scopedTracking} onOpen={openTitle} onEpisodes={onEpisodes} />
            )
          ) : needsServices && view !== "watchlist" && !(discovering && visibleHomeSections.some(id=>id==="manga"||id==="reading"||id==="games")) ? (
            <div className="empty-state">
              <SlidersHorizontal size={34} />
              <h3>Choose your services to get started</h3>
              <p>
                Scene shows films and series from the services you select. You can change them at any time in
                My services.
              </p>
              <button className="button primary" onClick={() => setDialog("services")}>
                Choose my services <ArrowRight size={16} />
              </button>
            </div>
          ) : discovering && ready ? (
            <DiscoverVariety order={displayedHomeSections} reserved={spotlightKey}><div className="home-sections">
              {displayedHomeSections.map((id) => (
                  <div key={id} className="home-section">
                    {id === "manga" || id === "reading" || id === "games" ? (
                      <Suspense fallback={<Skeletons row count={6} label="Loading your picks…" />}><MediaShelf kind={id} collection={library.manga} onManga={library.updateManga} onViewAll={()=>{setMangaInitialTab(id==="reading"?"mine":"explore");navigate(id==="games"?"gaming":"manga");}} onGame={setGameStatus} gameCollection={library.games} platforms={library.gamingPlatforms}
                        gamingEnabled={library.gamingEnabled} gameDetails={library.gameDetails} personal={library.home.similarPicks}
                        dismissed={library.dismissedPicks} onDismiss={library.dismissPick} /></Suspense>
                    ) : id === "arrivals" || id === "leaving" ? (
                      <ServiceActivity formats={homeFormats}
                        mode={id === "arrivals" ? "new" : "leaving"}
                        {...cardActions}
                        genre={genre}
                        extra={extra}
                        hideWatched={hideWatched}
                      />
                    ) : id === "personal" ? (
                      <><ForYou formats={homeFormats}
                        mode={library.recommendationMode} onMode={library.setRecommendationMode} onFavourites={library.addFavourites}
                        likedTitles={feedback.filter(f => f.liked).map(f => f.title)}
                        {...cardActions}
                        signature={recommendationSignature}
                        syncStatus={library.status}
                        syncMessage={library.message} storageWarning={library.storageWarning}
                        exclude={excluded}
                        genre={genre}
                        extra={extra}
                      />
                      {library.followedPeople.length>0&&<Suspense fallback={null}><PeopleFollowing compact accountId={account.id} follows={library.followedPeople} pending={library.pending} onFollow={library.followPerson} onPreferences={library.setPersonPreferences} onSeen={library.markPeopleUpdatesSeen} onChoose={p=>openPerson(p,"","following")} onSearch={()=>openPerson(null)} onViewAll={()=>openPerson(null,"","following")} onOpen={openTitle} onSave={cardActions.onSave} isSaved={cardActions.isSaved}/></Suspense>}</>
                    ) : id === "calendar" ? (
                      <EpisodeCalendar
                        spoilerFree={library.spoilerFree}
                        compact
                        items={scopedTracking}
                        onOpen={openTitle}
                        onEpisodes={onEpisodes}
                        onViewAll={openCalendar}
                      />
                    ) : (
                      <Discover formats={homeFormats}
                        {...cardActions}
                        sectionId={id}
                        extra={extra}
                        hideWatched={hideWatched}
                        genre={genre}
                        onGenres={mergeDiscoverGenres}
                      />
                    )}

                  </div>
                ))}
              {homeFormats.includes("movie")&&!library.home.hidden.includes("tonight")&&<Tonight featured {...cardActions} onMovieNight={()=>{setMovieNightEntry(true);navigate("watchlist");setWatchlistTab("shared");}}/>}
              {visibleHomeSections.length > 2 && <button className="button secondary discover-more" aria-expanded={showMoreDiscover} onClick={() => setShowMoreDiscover(!showMoreDiscover)}>{showMoreDiscover ? "Show fewer sections" : "More to explore"}</button>}
              {!visibleHomeSections.length && (
                <div className="quiet-empty">
                  <h3>Choose more for Home</h3>
                  <p>Pick the recommendations you want in Appearance & home.</p>
                  <button className="text-button" onClick={() => setDialog("account")}>
                    Customise home screen
                  </button>
                </div>
              )}
            </div></DiscoverVariety>
          ) : catalogueLoading ? (
            <Skeletons count={6} />
          ) : filtered.length ? (
            <div className="poster-grid">
              {filtered.map((t) =>
                view === "watchlist" && watchlistTab === "reviews" && !submitted ? (
                  <div className="review-card" key={t.id}>
                    <TitleCard title={t} {...cardActions} />
                    <p>
                      {library.reviews.find((r) => sameTitle(r.title, t))?.rating
                        ? `Your rating: ${library.reviews.find((r) => sameTitle(r.title, t))!.rating}/5`
                        : "Private note"}
                    </p>
                    {library.reviews.find((r) => sameTitle(r.title, t))?.note && (
                      <p className="private-note-preview">
                        {library.reviews.find((r) => sameTitle(r.title, t))!.note}
                      </p>
                    )}
                  </div>
                ) : (
                  <TitleCard key={t.id} title={t} {...cardActions} />
                ),
              )}
            </div>
          ) : (
            <div className="empty-state">
              {view === "watchlist" ? <Bookmark size={34} /> : <Search size={34} />}
              <h3>
                {browsing && browseError
                  ? "The catalogue couldn’t load"
                  : view === "watchlist" && base.length > 0
                    ? "No titles match this view"
                  : view === "watchlist"
                    ? watchlistTab === "saved"
                      ? activeCollection ? "No saved titles in this collection view" : availability !== "all"
                        ? "No saved titles in this view"
                        : "Your next watch is waiting"
                      : watchlistTab === "reviews"
                        ? "Your personal film journal starts here"
                        : `No ${watchlistTab === "hidden" ? "hidden" : watchlistTab} titles yet`
                    : hasFilters
                      ? "No matches for these filters"
                      : "Nothing here just yet"}
              </h3>
              <p>
                {browsing && browseError
                  ? "Try loading the catalogue again."
                  : browsing && browse.hasMore
                    ? "No matching titles in this batch. Load more below, or adjust your filters."
                    : view === "watchlist" && base.length > 0
                      ? `None of the ${base.length} titles match the current filters. Your saved titles and service preferences are kept.`
                    : view === "watchlist"
                      ? watchlistTab === "reviews"
                        ? "Open a title to add a star rating or a private note. Both save to your Scene account."
                        : activeCollection ? "Open Manage collection to choose saved titles. If you have already added some, check your service and genre filters." : "Save titles with the bookmark, or open a title to mark it watched, liked or not interested. Your lists save to your own Scene account."
                      : hasFilters
                        ? "Try clearing your filters or updating My services. Only titles with confirmed availability on your selected services appear."
                        : "Try another title, or search the full regional guide on JustWatch."}
              </p>
              {!(browsing && browseError) && filterDescription && <p>{filterDescription}</p>}
              {hasFilters && !(browsing && browseError) && <button className="button secondary" onClick={changeFilters}>Change filters</button>}
              <button
                className="button primary"
                onClick={() =>
                  browsing && browseError
                    ? loadBrowse(browseRetryPage, browseRetryPage > 1, browseKey, true)
                    : hasFilters
                      ? updateFilters(defaultFilters())
                      : navigate("discover")
                }
              >
                {browsing && browseError ? "Retry" : hasFilters ? "Clear filters" : "Explore picks"}
                <ArrowRight size={16} />
              </button>
            </div>
          )}
          {browsing && !needsServices && !catalogueLoading && browse.hasMore && (
            <div className="browse-pagination">
              <button
                className="button secondary"
                disabled={browseBusy}
                onClick={() => loadBrowse(browse.page + 1, true)}
              >
                {browseBusy ? <LoaderCircle className="spin" size={17} /> : <Plus size={17} />}{" "}
                {browseBusy ? "Loading more…" : view === "films" ? "Load more films" : "Load more series"}
              </button>
              <p role="status" aria-live="polite">
                {browseBusy ? "Loading the next batch…" : "Keep browsing. Your filters apply to every page."}
              </p>
            </div>
          )}
          {browsing && !needsServices && browse.capped && (
            <p className="fine-print browse-limit">
              You’ve reached the catalogue’s browsing limit. Narrow your filters or search for a title to find
              more.
            </p>
          )}
          </Suspense></SectionBoundary>
          {!guide && !discovery && submitted && searchScope!=="manga" && searchScope!=="games" && (
            <a
              className="full-search"
              href={`https://www.justwatch.com/${country.guide}/search?q=${encodeURIComponent(submitted)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span>
                <strong>Looking for more results?</strong>
                <span>Check the full {country.short} streaming guide for “{submitted}” on JustWatch.</span>
              </span>
              <ArrowUpRight size={22} />
            </a>
          )}
        </section>
        </div>}
        <footer>
          <span className="footer-brand"><SceneWordmark /></span>
          <p>
            <span className="footer-tagline">Your search starts here. Playback stays with the provider.</span>
            <a
              className="footer-attribution"
              href={`https://www.justwatch.com/${country.guide}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Availability by JustWatch <ArrowUpRight size={11} />
            </a>
          </p>
          <div className="footer-actions">
            <button onClick={() => setDialog("about")}>About & data sources</button>
            <button onClick={() => setDialog("feedback")}>Feedback</button>
          </div>
          <span className="footer-region">
            <Globe2 size={14} /> {country.short}
          </span>
        </footer>
      </main>
      <dialog
        ref={modal}
        onScroll={(e) => {
          const el = e.currentTarget;
          if (dialog === "title") {
            const hero = el.querySelector<HTMLElement>(".title-hero");
            el.toggleAttribute("data-scrolled", el.scrollTop > (hero?.offsetHeight || 0) - 54);
          }
        }}
        className={`modal ${dialog === "title" ? "title-modal" : dialog === "account" ? "account-modal" : ""}`}
        onCancel={() => setDialog(null)}
        onClose={() => setDialog(null)}
        onClick={(e) => {
          if (e.target === e.currentTarget) setDialog(null);
        }}
        aria-labelledby="dialog-title"
      >
        <div className="modal-toolbar">
          {dialog === "title" && detail && (
            <span className="film-bar-name" aria-hidden="true">{detail.name}</span>
          )}
          <button className="close-dialog" aria-label="Close dialog" onClick={() => setDialog(null)}>
            <X size={21} />
          </button>
        </div>
        <div className="modal-inner">
          <SectionBoundary section={dialog || "closed"}><Suspense fallback={<p role="status">Loading…</p>}>
          {dialog === "feedback" && <><h2 id="dialog-title">Help improve Scene</h2><FeedbackForm /></>}
          {dialog === "people" && (
            <PeopleExplorer
              key={(person?.id || "search") + "-" + peopleQuery + "-" + peopleView + "-" + activeServices.join(",")}
              initialPerson={person}
              initialQuery={peopleQuery}
              initialView={peopleView}
              following={{accountId:account.id,follows:library.followedPeople,pending:library.pending,onFollow:library.followPerson,onPreferences:library.setPersonPreferences,onSeen:library.markPeopleUpdatesSeen}}
              {...cardActions}
            />
          )}
          {dialog === "releases" && <ReleaseManager />}
          {dialog === "account" && (
            <>
              <AccountPanel
                profileLibrary={library}
                regionStatus={`${country.short} · ${selected.length} ${selected.length === 1 ? "service" : "services"}`}
                favouritesCount={likedTitles.length}
                followingCount={library.followedPeople.length}
                regionSettings={
                  <>
                    <RegionSelect value={library.region} onChange={value => onRegionChange(value, "account")} />
                    <SubscriptionSummary key={library.region} library={library} open={openTitle} />
                    <div className="account-services-title">
                      <h3>Streaming services</h3>
                      <span role="status">{selected.length} selected</span>
                    </div>
                    {serviceOptions}
                    <p className="fine-print">Your choices filter film and TV listings. Add-on channels are separate subscriptions.</p>
                  </>
                }
                initialSection={accountSection}
                onInitialSectionHandled={() => setAccountSection(null)}
                viewingSettings={<SpoilerSettings enabled={library.spoilerFree} onChange={library.setSpoilerFree} />}
                avatar={library.avatar}
                onAvatarChange={library.setAvatar}
                experienceSettings={<TasteSetup onSave={library.addFavourites} likedTitles={likedTitles} syncStatus={library.status} syncMessage={library.message} storageWarning={library.storageWarning} />}
                tasteProfileSettings={<TasteProfile feedback={feedback} ratings={library.reviews} ready={library.ready} loaded={library.loaded} syncStatus={library.status} onOpen={openTitle} />}
                feedbackSettings={<>
                  <FeedbackForm />
                  <PerformanceSharing enabled={library.sharePerformance} onChange={library.setSharePerformance} />
                  {account.role === "owner" && <FeedbackInbox />}
                </>}
                syncStatus={<SyncStatus {...library} compact />}
                gamingEnabled={library.gamingEnabled}
                gamingPlatforms={library.gamingPlatforms}
                onGamingChange={library.setGaming}
                onGamePlatform={library.setGamePlatform}
                onOpenGaming={() => {
                  setDialog(null);
                  navigate("gaming");
                }}
                onOpen={openTitle}
                onManageReleases={() => setDialog("releases")}
                onOpenFollowing={() => openPerson(null,"","following")}
                pending={library.pending}
                home={library.home}
                onHomeChange={library.setHome}
                theme={library.theme}
                onThemeChange={(theme) => {
                  library.setTheme(theme);
                  if (halloween) library.setSeasonal(false);
                }}
                seasonal={library.seasonal}
                onSeasonalChange={library.setSeasonal}
                onSetup={() => {
                  setDialog(null);
                  setSetup(true);
                }}
              />
            </>
          )}
          {dialog === "services" && (
            <>
              <p className="eyebrow">MAKE SCENE YOURS</p>
              <h2 id="dialog-title">Your services. Your picks.</h2>
              <p className="modal-intro">
                Choose the services you use. Scene automatically shows titles available through these
                services, and saves your choices to your own Scene account.
              </p>
              <SyncStatus {...library} />
              <RegionSelect value={library.region} onChange={onRegionChange} />
              <SubscriptionSummary key={library.region} library={library} open={openTitle} />
              {serviceOptions}
              <p className="fine-print">
                Your preferences are private to your sign-in. This doesn’t sign in to streaming accounts or
                confirm your subscription tier. Add-on channels are separate subscriptions.
              </p>
              <div className="modal-footer">
                <span>{selected.length} services selected</span>
                <button className="button primary" onClick={() => setDialog(null)}>
                  Done <Check size={16} />
                </button>
              </div>
            </>
          )}
          {dialog === "about" && (
            <>
              <p className="eyebrow">A LITTLE TRANSPARENCY</p>
              <h2 id="dialog-title">One place to start watching.</h2>
              <div className="about-body">
                <p>
                  Scene helps you find films and series, remember what you want to watch, and open regional viewing
                  options. You watch through the provider and keep your existing subscriptions.
                </p>
                <h3>{live ? "Live catalogue connected" : "This is the starter version"}</h3>
                {live && feed === "tmdb" ? (
                  <>
                    <h4>Browsing and search</h4>
                    <ul className="about-list">
                      <li>
                        Films and TV Series browse the TMDB catalogue page by page, starting with popular
                        titles.
                      </li>
                      <li>Browsing and search show subscription or free listings on your selected services. Search explains when titles match but no listing is confirmed under your filters.</li>
                      <li>
                        Subscription and free/ad-supported offers on your services appear together; rental and
                        purchase offers are excluded.
                      </li>
                      <li>
                        Genre, year, score, original-language and film-length filters narrow the results.
                      </li>
                      <li>
                        Discover has live popular, highly rated, recent-release and short-film sections. For
                        you uses up to three liked or highly rated titles and skips titles already in your
                        saved history.
                      </li>
                    </ul>
                    <h4>Your lists</h4>
                    <ul className="about-list">
                      <li>Your watchlist keeps saved titles visible even when they leave your services.</li>
                      <li>
                        Mark titles watched, liked or not interested. Hidden titles can be restored from
                        Watchlist → Hidden.
                      </li>
                      <li>
                        Use Check saved titles to refresh watchlist availability; checks older than 24 hours
                        are marked for review.
                      </li>
                    </ul>
                    <h4>Upcoming and reminders</h4>
                    <ul className="about-list">
                      <li>
                        Upcoming → Streaming shows selected UK provider announcements, including returning
                        seasons, filtered by My services. It’s a selection reviewed daily, not a complete
                        calendar.
                      </li>
                      <li>
                        Follow a streaming release with Remind me, then turn on device notifications in your
                        account for a reminder on its announced date.
                      </li>
                      <li>
                        Upcoming → Cinema & digital shows announced cinema and digital film dates for your region,
                        regardless of My services.
                      </li>
                      <li>
                        The episode calendar shows published air dates for tracked series, which may differ
                        from regional streaming dates. None of these dates confirm a title is in your subscription,
                        and they can change.
                      </li>
                    </ul>
                    <h4>Where the data comes from</h4>
                    <ul className="about-list">
                      <li>Search and title checks use TMDB. Regional availability is supplied by JustWatch.</li>
                      <li>Standard viewing links open TMDB’s watch-options page.</li>
                      <li>Optional direct provider links use Watchmode, only when you ask for them.</li>
                    </ul>
                  </>
                ) : (
                  <p>
                    {live
                      ? "Search uses Watchmode for films, TV and regional availability. Curated picks and watchlist cards show saved listings; opening a title refreshes them. Coverage varies by provider, title and subscription tier. Confirm the offer with the provider before paying."
                      : "The starting collection includes curated films and series. TV title search connects to TVmaze. Offers on curated titles were checked on 17 October 2026: a snapshot, not continuously updated. New TV results may have no confirmed regional offers. Use “Check on JustWatch” to verify."}
                  </p>
                )}
                {!live && (
                  <p>
                    Live film and TV availability is temporarily unconfigured. Curated picks remain available.
                  </p>
                )}
                <h3>Optional Gaming</h3>
                <p>
                  Enable Gaming in your account settings to browse a selected game catalogue, filter by
                  platform and keep a private Play later, Playing and Finished list. Games also appear in the
                  main search and in Upcoming → Games when Gaming is enabled. Game details link to official
                  publisher or platform pages. Coverage is a selection, checked on the date shown; it is not a
                  live or complete catalogue. Platform dates and editions may differ. Game subscription
                  inclusion is not tracked. Turning Gaming off keeps your saved games and platform choices.
                </p>
                <h3>Your data stays with you</h3>
                <ul className="about-list">
                  <li>
                    Account → Your data &amp; account lets you download your personal Scene records or
                    permanently delete your account. Deletion also removes shared lists you own and your
                    contributions to other lists. The last active owner cannot delete their account.
                  </li>
                  <li>
                    Your theme, home layout, private ratings and notes, watchlist, liked, watched and hidden
                    titles, servicesForRegion, titleForRegion, followed actors and directors, and selected services save to your Scene account and sync across devices.
                  </li>
                  <li>
                    Each person has a separate library. Members can’t read each other’s private libraries.
                    Episode tracking is manual and private. Spoiler-free mode hides unwatched episode titles and title synopses until you reveal them. The series guide shows listed status, season counts and estimated viewing time.
                  </li>
                  <li>
                    Shared lists show invited members only the titles added to them, participant names and
                    vote totals, never your personal watchlist or episode history.
                  </li>
                  <li>
                    The project owner and authorised database administrators can inspect stored records; this
                    is not end-to-end encrypted. Accounts and saved data are stored with Supabase.
                  </li>
                  <li>
                    Removing someone’s access blocks future requests but doesn’t erase stored records or a
                    copy already on their device.
                  </li>
                  <li>
                    A local copy keeps browsing available offline after sign-in; pending changes sync when you
                    reconnect. Use My services or Watchlist to check saving status, and sync pending changes
                    before signing out.
                  </li>
                  <li>
                    Tab filters, browsing position and catalogue caches are kept separately for each account.
                    When this browser detects sign-out, it clears that account’s local copy where it can.
                    Catalogue responses are cached for up to 10 minutes.
                  </li>
                  <li>
                    Search queries are sent to our catalogue sources. The owner’s existing browser lists are
                    merged on first use.
                  </li>
                  <li>Scene doesn’t ask for your streaming passwords and doesn’t play or download films.</li>
                </ul>
                <h3>Sources & credits</h3>
                <div className="tmdb-credit">
                  <a href="https://www.themoviedb.org" target="_blank" rel="noopener noreferrer">
                    <img src="/tmdb-logo.svg" width="110" height="15" alt="TMDB" />
                  </a>
                  <p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
                  <p>
                    Streaming availability data is provided by{" "}
                    <a href={`https://www.justwatch.com/${country.guide}`} target="_blank" rel="noopener noreferrer">
                      JustWatch
                    </a>
                    .
                  </p>
                </div>
                <p>
                  TV metadata and artwork:{" "}
                  <a href="https://www.tvmaze.com" target="_blank" rel="noreferrer">
                    TVmaze
                  </a>
                  , data under{" "}
                  <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">
                    CC BY-SA
                  </a>
                  . Curated availability and film references:{" "}
                  <a href={`https://www.justwatch.com/${country.guide}`} target="_blank" rel="noreferrer">
                    JustWatch {country.short}
                  </a>
                  . Optional direct provider links:{" "}
                  <a href="https://api.watchmode.com/" target="_blank" rel="noreferrer">
                    Watchmode
                  </a>
                  . Individual title details link to their sources. Artwork and service names belong to their
                  respective owners. Scene is an independent personal project.
                </p>
              </div>
              <button className="button primary" onClick={() => setDialog(null)}>
                Back to discovering <ArrowRight size={17} />
              </button>
            </>
          )}
          {dialog === "updates" && <UpdatesInbox updates={updates}
            digest={<WeeklyDigest library={library} updates={updates} onOpen={openTitle}
              onUpcoming={()=>{setDialog(null);navigate("upcoming");}} />}
            onOpen={openTitle} onUpcoming={()=>{setDialog(null);navigate("upcoming");}} onSettings={()=>{setAccountSection("settings-notifications");setDialog("account");}}/>}
          {dialog === "title" && detail && (
            <>
              <TitleHero key={"hero-" + detail.id} title={detail} />
              <div className="film-body" key={detail.id}>
                <TitleExtrasPanel onPerson={openPerson} title={detail} tracking={detailProgress?.tracking} {...cardActions} hideWatched={hideWatched}>
                  <ReleaseBadge release={detail.upcomingRelease} detail />
                  <ReminderButton title={detail} />
                  {detail.kind === "movie" && library.canUndo && library.undoFilm && sameTitle(detail, library.undoFilm) &&
                    <div className="film-place fp-panel" role="status">
                      <div className="fp-line"><strong>Marked as watched</strong>
                        <button type="button" onClick={undoLastFeedback}>Undo</button>
                      </div>
                    </div>}
                  {detail.kind === "movie" && <FilmProgress library={library} title={detail} />}
                  {detail.kind === "series" && (
                    <ProgressNotes ref={seriesNotes} library={library}
                      target={{ kind: "episode", id: titleKey(detail), progress: detailProgress }} />
                  )}
                  {detail.kind === "series" && (
                    <details className="film-section film-episodes">
                      <summary className="film-line">
                        <Tv />
                        Episodes
                        <ChevronDown className="film-caret" />
                      </summary>
                      <SeriesGuide
                        key={"guide-" + detail.id}
                        title={detail}
                        progress={detailProgress}
                      />
                      <EpisodeTracker
                        onNote={(season, episode) => seriesNotes.current?.episode(season, episode)}
                        spoilerFree={library.spoilerFree}
                        onSpoilerFreeChange={library.setSpoilerFree}
                        key={"episodes-" + (detail.tmdbId || detail.id)}
                        title={detail}
                        progress={detailProgress}
                        onTrack={library.track}
                        onEpisodes={onEpisodes}
                      />
                    </details>
                  )}
                  <section className="film-watch" aria-labelledby="where-to-watch">
                    <div className="film-watch-heading">
                      <h3 id="where-to-watch" tabIndex={-1}>
                        Where to watch
                      </h3>
                      <span aria-label={country.name}>
                        <Globe2 size={15} />
                        {country.short}
                      </span>
                    </div>
                    {detailError && (
                      <p className="error-notice" role="alert">
                        {detailError}
                      </p>
                    )}
                    {correction && (
                      <p className="error-notice" role="status">
                        {correction.message}{" "}
                        <a href={correction.source} target="_blank" rel="noopener noreferrer">
                          View UK source
                        </a>
                      </p>
                    )}
                    {detailError && !detailBusy && (
                      <button
                        className="button secondary"
                        disabled={directBusy}
                        onClick={() => openTitle(detail, true)}
                      >
                        <RefreshCw size={16} /> Try again
                      </button>
                    )}
                    <WatchOptions title={detail} offers={detailOffers} selected={activeServices} checking={detailBusy} />
                  </section>
                  <TitleSynopsis key={String(maskStory)} hidden={maskStory} text={detail.summary || ""} />
                </TitleExtrasPanel>
                <details className="film-section film-more">
                  <summary className="film-line">
                    <Ellipsis />
                    More
                    <ChevronDown className="film-caret" />
                  </summary>
                  <div className="film-tools">
                    <details className="film-subsection">
                      <summary className="film-line">
                        <Star />
                        Rating &amp; notes
                        <ChevronDown className="film-caret" />
                      </summary>
                      <FeedbackButtons omitWatched title={detail} feedback={feedback} onFeedback={onFeedback} />
                      <PersonalReview
                        key={"review-" + detail.id}
                        title={detail}
                        rating={library.reviews.find((r) => sameTitle(r.title, detail))?.rating || null}
                        note={library.reviews.find((r) => sameTitle(r.title, detail))?.note || ""}
                        onChange={library.review}
                      />
                      {(undoFeedback || library.canUndo) && toast && (
                        <button className="text-button" onClick={undoLastFeedback}>
                          Undo last change
                        </button>
                      )}
                    </details>
                    <ShareTitle
                      key={"share-" + (detail.tmdbId || detail.id)}
                      title={detail}
                      onManage={() => {
                        setDialog(null);
                        navigate("watchlist");
                        setWatchlistTab("shared");
                      }}
                    />
                    <details className="film-subsection">
                      <summary className="film-line">
                        <Info />
                        Availability details
                        <ChevronDown className="film-caret" />
                      </summary>
                      <p className="fine-print availability-credit">
                        {detail.dataSource === "tmdb" && (
                          <>
                            Listings by{" "}
                            <a
                              href={`https://www.justwatch.com/${country.guide}`}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              JustWatch
                            </a>{" "}
                            via TMDB.{" "}
                          </>
                        )}
                        {checkedDate && <>Checked {checkedDate}. </>}
                        {directOffers && "Direct links refreshed. "}
                        Availability can change. Check the title and your plan with the service.
                      </p>
                      {canLoadDirect && detail.dataSource === "tmdb" && !directOffers && (
                        <div className="direct-links-option">
                          <button
                            className="button secondary"
                            disabled={detailBusy || directBusy}
                            onClick={loadDirectLinks}
                          >
                            {directBusy ? (
                              <LoaderCircle className="spin" size={16} />
                            ) : (
                              <ArrowUpRight size={16} />
                            )}{" "}
                            {directBusy ? "Looking for links…" : "Get direct links"}
                          </button>
                          <p className="fine-print">Direct links use Watchmode credits.</p>
                        </div>
                      )}
                      {directMessage && (
                        <p className="fine-print" role="status">
                          {directMessage}
                        </p>
                      )}
                      <a
                        className="button secondary full-width"
                        href={availabilityUrl(detail)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {detail.dataSource === "tmdb" ? "Full streaming guide" : "Check JustWatch"}{" "}
                        <ArrowUpRight size={17} />
                      </a>
                    </details>
                    <FeedbackForm title={detail} defaultKind="availability" />
                    {safeUrl(detail.sourceUrl) && (
                      <p className="source-credit">
                        Title data from{" "}
                        <a href={safeUrl(detail.sourceUrl)} target="_blank" rel="noopener noreferrer">
                          {detail.sourceUrl?.includes("tvmaze")
                            ? "TVmaze"
                            : detail.sourceUrl?.includes("themoviedb")
                              ? "TMDB"
                              : "Source"}{" "}
                          <ArrowUpRight size={11} />
                        </a>
                      </p>
                    )}
                  </div>
                </details>
              </div>
            </>
          )}
          </Suspense></SectionBoundary>
        </div>
      </dialog>
      <div
        className={`toast ${toast ? "visible" : ""} ${toastWarning ? "warning" : ""}`}
        role="status"
        aria-live="polite"
      >
        {toastWarning ? <Info size={17} /> : <Check size={17} />}
        <span key={toast} className="toast-message">{toast}</span>
        {(undoFeedback || library.canUndo) && <button onClick={undoLastFeedback}>Undo</button>}
      </div>
      </MediaDetailsProvider>
    </div>
  );
}
