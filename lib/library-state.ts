import { readFilmPlace, type FilmPlace, type FilmPlaceChange } from "./film-progress";
import { applyGoals, copyTargets, goalChange, readGoals, type YearlyGoals, type GoalChange } from "./entertainment-goals";
import { applyGameProgress, gameProgressChange, readGameProgress, type GameStatsById, type GameProgressChange } from "./game-progress";
import { applyProgressNote, cleanNoteChange, readProgressNotes, type NoteChange, type ProgressNote } from "./progress-notes";
import { validCalendarDate } from "./episode-calendar";
import type { SaveRecords } from "./watchlist-rescue";
import { applyGuideChange, cleanGuideLibrary, guides, validProgress, type GuideChange, type GuideLibrary } from "./game-guides";
import {activityChanges,readHistory,validStamp,type Moment} from "./activity-history";
import { cleanCost, readCosts, type ServiceCost, type ServiceCosts } from "./subscriptions";
import { isRegion, resolveRegion, type Region } from "./region";
import {cleanManga,cleanMangaCollection,validMangaFields,type Manga,type MangaProgress,type MangaCollection} from "./manga-state";
import { validRules, type SmartRules } from "./smart-collections";
import { collectionId, collectionName, readCollections, type PersonalCollection } from "./collections";
import { cleanPreset, isRecommendationMode, type FilterPreset, type RecommendationMode } from "./filter-presets";
import { cleanFollowPerson, readFollows, validPersonPreferences, peopleFollowLimit, type FollowedPerson, type PersonPreferences } from "./people-following";
import type { Person } from "./people";
import { validProfilePhoto } from "./profile-photo";
import {
  cleanGameCollection,
  cleanGameSnapshot,
  cleanGameSnapshots,
  gamePlatforms,
  isGameId,
  isGamePlatform,
  isGameStatus,
  type GameCollection,
  type GamePlatform,
  type GameStatus,
  type Game,
} from "./gaming-state";
import { cleanUpcomingRelease } from "./upcoming";
import { resolveHome, validHomePatch, migrateHomePatch, type HomePreferences } from "./home-preferences";
import { services, servicesForRegion, titleForRegion, sameTitle, type Title } from "./catalogue";
import { type Feedback } from "./preferences";
import { isTheme, resolveTheme, type ThemeId } from "./themes";
import { validEpisodeNumber, type SeriesProgress } from "./episodes";

export type LibraryEntry = {
  title: Title;
  saved?: boolean;
  watched?: boolean;
  liked?: boolean;
  hidden?: boolean;
  progress?: SeriesProgress;
  filmPlace?: FilmPlace;
  rating?: number | null;
  note?: string;
};
export type LibraryDocument = {
  entries: Record<string, LibraryEntry>;
  services: Record<string, boolean>;
  receipts: string[];
  history?: Moment[];
  manga?: MangaCollection;
  games?: GameCollection;
  gameGuides?: GuideLibrary;
  gameDetails?: Record<string, Game>;
  preferences?: {
    region?: Region;
    collections?: Record<string, PersonalCollection | null>;
    followedPeople?: Record<string, FollowedPerson | null>;
    filterPresets?: Record<string, FilterPreset | null>;
    recommendationMode?: RecommendationMode;
    sharePerformance?: boolean;
    spoilerFree?: boolean;
    progressNotes?: ProgressNote[];
    dismissedPicks?: string[];
    weeklyDigest?: boolean;
    goals?: YearlyGoals;
    gameProgress?: GameStatsById;
    avatar?: string | null;
    gaming?: boolean;
    gamePlatforms?: Partial<Record<GamePlatform, boolean>>;
    autoAvailability?: boolean;
    seasonal?: boolean;
    theme?: ThemeId;
    onboarded?: boolean;
    home?: Partial<HomePreferences>;
    historyOff?: boolean;
    plans?: Record<string, string>;
    saveRecords?: SaveRecords;
    serviceCosts?: Partial<Record<Region,ServiceCosts>>;
  };
};
export type ReviewFields = { rating?: number | null; note?: string };
export type LibraryOperation =
  | FilmPlaceChange
  | { type: "dismiss-pick"; key: string; value: boolean }
  | { type: "weekly-digest"; value: boolean }
  | GoalChange
  | GameProgressChange
  | NoteChange
  | GuideChange
  | { type:"history"; action:"pause"|"resume"|"clear" }
  | { type: "service-cost"; region: Region; key: string; value: ServiceCost | null }
  | { type: "rescue-remove"; key: string; savedOn: string | null }
  | { type: "rescue"; key: string; until: string | null; restoreDate?: string }
  | { type: "plan"; key: string; date: string | null }
  | { type: "region"; value: Region }
  | {type:"manga-progress";manga:Manga;fields:Partial<MangaProgress>|null}
  | {type:"collection";id:string;action:"create"|"rename"|"delete";name?:string}
  | { type: "smart-collection"; action: "create" | "edit"; id: string; name: string; rules: SmartRules }
  | {type:"collection-member";id:string;key:string;value:boolean}
  | { type: "person-follow"; person: Person; value: boolean; at: number }
  | { type: "person-preferences"; id: number; fields: PersonPreferences; at: number }
  | { type: "filter-preset"; id: string; value: FilterPreset | null }
  | { type: "recommendation-mode"; value: RecommendationMode }
  | { type: "share-performance"; value: boolean }
  | { type: "spoiler-free"; value: boolean }
  | { type: "avatar"; value: string | null }
  | { type: "gaming"; value: boolean }
  | { type: "game-platform"; key: GamePlatform; value: boolean }
  | { type: "game-status"; id: string; value: GameStatus | null; game?: Game }
  | { type: "auto-availability"; value: boolean }
  | { type: "seasonal"; value: boolean }
  | { type: "refresh"; title: Title }
  | { type: "home"; fields: Partial<HomePreferences> }
  | { type: "review"; title: Title; fields: ReviewFields }
  | { type: "onboard"; value: true }
  | { type: "tracking"; title: Title; value: boolean }
  | { type: "episode"; title: Title; season: number; episodes: number[]; value: boolean }
  | { type: "theme"; value: ThemeId }
  | { type: "service"; key: string; value: boolean; import?: boolean }
  | {
      type: "title";
      title: Title;
      fields: Partial<Record<"saved" | "watched" | "liked" | "hidden", boolean>>;
      import?: boolean;
    };
export type Mutation = { at?:number; day?:string; id: string; operations: LibraryOperation[]; undoOf?: string; undoBase?: string | null };
export function canUndoMutation(source: LibraryDocument, id: string, before: string | null) {
  return source.receipts.at(-1) === id && (source.receipts.at(-2) ?? null) === before;
}
// Undo is deliberately conservative: a newer update on any device wins.
// Use the same receipt check during optimistic replay and the server's revision-checked write.
export function applyMutation(source: LibraryDocument, batch: Mutation): LibraryDocument {
  if (source.receipts.includes(batch.id)) return source;
  const allowed = !batch.undoOf || canUndoMutation(source, batch.undoOf, batch.undoBase ?? null);
  // Replay uses the original local day, even if an offline save syncs weeks later.
  const saveDay = !batch.undoOf && validStamp(batch) ? batch.day : undefined;
  const document = allowed ? applyOperations(source, batch.operations, saveDay) : { ...source };
  if(allowed&&!batch.operations.some(op=>op.type==="history"&&op.action==="clear")) {
    const moments=activityChanges(source,document,batch,titleKey);
    if(moments.length||source.history)document.history=moments;
  }
  return { ...document, receipts: [...document.receipts, batch.id].slice(-200) };
}
export const emptyLibrary = (): LibraryDocument => ({ entries: {}, services: {}, receipts: [] });
export function titleKey(t: Title) {
  return t.tmdbId ? `tmdb-${t.kind}-${t.tmdbId}` : t.imdbId ? `imdb-${t.imdbId}` : t.id;
}
function validPickKey(key: unknown): key is string {
  return typeof key === "string" && (/^manga:kitsu-[1-9]\d{0,9}$/.test(key) ||
    (key.startsWith("game:") && isGameId(key.slice(5))));
}
function readDismissedPicks(value: unknown): string[] {
  return Array.isArray(value) ? [...new Set(value.filter(validPickKey))].slice(-500) : [];
}

export function applyOperations(source: LibraryDocument, operations: LibraryOperation[], saveDay?: string): LibraryDocument {
  const doc = {
    manga: cleanMangaCollection(source.manga),
    games: cleanGameCollection(source.games),
    gameGuides: cleanGuideLibrary(source.gameGuides),
    gameDetails: cleanGameSnapshots(source.gameDetails),
    entries: Object.assign(Object.create(null), source.entries) as Record<string, LibraryEntry>,
    services: { ...source.services },
    receipts: [...source.receipts],
    ...(source.history?{history:source.history}:{}),
    preferences: { ...source.preferences },
  };
  function records() {
    if (!doc.preferences.saveRecords || doc.preferences.saveRecords === source.preferences?.saveRecords)
      doc.preferences.saveRecords = { ...source.preferences?.saveRecords };
    return doc.preferences.saveRecords;
  }
  function saved(key: string, wasSaved: boolean, isSaved: boolean, imported = false) {
    if (wasSaved === isSaved) return;
    if (isSaved && saveDay && !imported) records()[key] = { savedOn: saveDay };
    else if (doc.preferences.saveRecords?.[key]) delete records()[key];
  }
  for (const op of operations) {
    if (op.type === "region") {
      if (resolveRegion(doc.preferences.region) !== op.value) {
        for (const [key, entry] of Object.entries(doc.entries)) doc.entries[key] = { ...entry, title: titleForRegion(entry.title, op.value) };
      }
      doc.preferences.region = op.value; continue;
    }
    if (op.type === "rescue-remove") {
      // A queued removal must not erase progress or a new save from another device.
      const { key } = op, id = key.slice(key.indexOf(":") + 1);
      if ((doc.preferences.saveRecords?.[key]?.savedOn ?? null) !== op.savedOn ||
          Object.keys(doc.preferences.plans || {}).some(k => k === key || k.startsWith(key + ":s"))) continue;
      if (key.startsWith("game:")) {
        if (doc.games[id] !== "later") continue;
        delete doc.games[id];
        delete doc.gameDetails[id];
      } else if (key.startsWith("manga:")) {
        const state = doc.manga[id]?.progress;
        if (state?.status !== "planned" || state.chapters || state.volumes) continue;
        delete doc.manga[id];
      } else {
        const entry = Object.entries(doc.entries).find(([, e]) => titleKey(e.title) === id);
        if (!entry) continue;
        const [entryKey, current] = entry;
        if (!current.saved || current.watched || current.hidden || current.filmPlace || current.progress?.tracking ||
            Object.values(current.progress?.episodes || {}).some(s => Object.values(s).some(Boolean))) continue;
        doc.entries[entryKey] = { ...current, saved: false };
      }
      saved(key, true, false);
      continue;
    }
    if (op.type === "rescue") {
      const key = op.key, id = key.slice(key.indexOf(":") + 1);
      const eligible = key.startsWith("game:") ? doc.games[id] === "later"
        : key.startsWith("manga:") ? doc.manga[id]?.progress.status === "planned"
        : Object.values(doc.entries).some(e => e.saved && titleKey(e.title) === id);
      if (!eligible) continue;
      const savedOn = op.restoreDate ?? doc.preferences.saveRecords?.[key]?.savedOn;
      if (!savedOn && !op.until) delete records()[key];
      else records()[key] = { ...(savedOn && { savedOn }), ...(op.until && { snoozedUntil: op.until }) };
      continue;
    }
    if (op.type === "manga-progress") {
      const id = op.manga.id, old = doc.manga[id];
      if (op.fields === null) delete doc.manga[id];
      else {
        if (!old && Object.keys(doc.manga).length >= 500) throw Error("You can track up to 500 manga.");
        const manga = !op.manga.genres && old?.manga.genres ? { ...op.manga, genres: old.manga.genres } : op.manga;
        doc.manga[id] = { manga, progress: {
          ...(old?.progress || { status: "planned", chapters: 0, volumes: 0 }), ...op.fields,
        } };
      }
      saved("manga:" + id, old?.progress.status === "planned", doc.manga[id]?.progress.status === "planned");
      continue;
    }
    if(op.type === "collection" || op.type === "smart-collection" || op.type === "collection-member") {
      const collections = {...doc.preferences.collections}, old = collections[op.id];
      if(op.type === "collection" || op.type === "smart-collection") {
        if(op.action === "create" && !Object.prototype.hasOwnProperty.call(collections,op.id)) {
          if(readCollections(collections).length>=20)throw Error("You can have up to 20 collections.");
          collections[op.id] = { id: op.id, name: op.name!, members: {},
            ...(op.type === "smart-collection" && { rules: op.rules }) };
        } else if (op.action === "edit" && old?.rules) {
          collections[op.id] = { ...old, name: op.name, rules: op.rules };
        } else if(op.action === "rename" && old) collections[op.id]={...old,name:op.name!};
        else if(op.action === "delete") collections[op.id]=null;
      } else if(old && old.rules === undefined) {
        if (op.value) {
          // Film and TV collections predate the mixed shelf and use bare title keys.
          const available = op.key.startsWith("game:")
            ? Object.hasOwn(doc.games, op.key.slice(5))
            : op.key.startsWith("manga:")
              ? Object.hasOwn(doc.manga, op.key.slice(6)) && doc.manga[op.key.slice(6)].progress.status !== "dropped"
              : Object.values(doc.entries).some(e =>
                  (e.saved || e.watched || e.filmPlace || e.progress?.tracking) && titleKey(e.title) === op.key);
          if (!available) continue;
        }
        if(op.value && !old.members[op.key] && Object.values(old.members).filter(Boolean).length>=500)throw Error("A collection can contain up to 500 titles.");
        collections[op.id]={...old,members:{...old.members,[op.key]:op.value}};
      }
      doc.preferences.collections=collections;continue;
    }

    if (op.type === "person-follow") {
      const follows={...doc.preferences.followedPeople},id=String(op.person.id);
      if(op.value&&!follows[id]&&readFollows(follows).length>=peopleFollowLimit)throw Error("You can follow up to 20 people. Unfollow someone first.");
      follows[id]=op.value?(follows[id]||{person:op.person,role:"all",alerts:false,followedAt:op.at,seenThrough:op.at}):null;
      if(Object.keys(follows).length>200)for(const key of Object.keys(follows))if(follows[key]===null&&key!==id)delete follows[key];
      doc.preferences.followedPeople=follows;continue;
    }
    if(op.type==="person-preferences"){
      const follows={...doc.preferences.followedPeople},old=follows[String(op.id)];
      if(old){const next={...old,...op.fields,seenThrough:Math.max(old.seenThrough,op.fields.seenThrough||0)};
       if(op.fields.alerts===true&&!old.alerts)next.seenThrough=Math.max(next.seenThrough,op.at);
       follows[String(op.id)]=next;doc.preferences.followedPeople=follows;}
      continue;
    }
    if (op.type === "filter-preset") {
      const presets = { ...doc.preferences.filterPresets };
      if (op.value && !presets[op.id] && Object.values(presets).filter(Boolean).length >= 12) throw Error("You can save up to 12 filters.");
      // Deletions retain a tombstone so an older device cannot restore the preset.
      presets[op.id] = op.value;
      if (Object.keys(presets).length > 100) {
        for (const key of Object.keys(presets)) if (presets[key] === null && key !== op.id) delete presets[key];
      }
      doc.preferences.filterPresets = presets;
      continue;
    }
    if (op.type === "recommendation-mode") { doc.preferences.recommendationMode = op.value; continue; }
    if (op.type === "weekly-digest") {
      doc.preferences.weeklyDigest = op.value;
      continue;
    }
    if (op.type === "goals") {
      doc.preferences.goals = applyGoals(doc.preferences.goals, op);
      continue;
    }
    if (op.type === "game-progress") {
      doc.preferences.gameProgress = applyGameProgress(doc.preferences.gameProgress, op);
      continue;
    }
    if (op.type === "progress-note") {
      doc.preferences.progressNotes = applyProgressNote(doc.preferences.progressNotes, op);
      continue;
    }
    if (op.type === "spoiler-free") { doc.preferences.spoilerFree = op.value; continue; }
    if (op.type === "share-performance") { doc.preferences.sharePerformance = op.value; continue; }
    if (op.type === "avatar") {
      if (op.value !== null && !validProfilePhoto(op.value)) throw Error("Invalid profile photo.");
      doc.preferences.avatar = op.value;
      continue;
    }
    if (op.type === "guide-progress") {
      doc.gameGuides = applyGuideChange(doc.gameGuides, op);
      continue;
    }
    if (op.type === "dismiss-pick") {
      const keys = readDismissedPicks(doc.preferences.dismissedPicks).filter(k => k !== op.key);
      if (op.value) keys.push(op.key);
      doc.preferences.dismissedPicks = keys.slice(-500);
      continue;
    }
    if (op.type === "gaming") {
      doc.preferences.gaming = op.value;
      continue;
    }
    if (op.type === "game-platform") {
      doc.preferences.gamePlatforms = { ...doc.preferences.gamePlatforms, [op.key]: op.value };
      continue;
    }
    if (op.type === "game-status") {
      saved("game:" + op.id, doc.games[op.id] === "later", op.value === "later");
      if (op.value) {
        if (!doc.games[op.id] && Object.keys(doc.games).length >= 500) throw Error("You can save up to 500 games.");
        doc.games[op.id] = op.value;
        const game = cleanGameSnapshot(op.game);
        if (game?.id === op.id) doc.gameDetails[op.id] = game;
      } else { delete doc.games[op.id]; delete doc.gameDetails[op.id]; }
      continue;
    }
    if (op.type === "auto-availability") {
      doc.preferences.autoAvailability = op.value;
      continue;
    }
    if (op.type === "seasonal") {
      doc.preferences.seasonal = op.value;
      continue;
    }
    if(op.type==="history"){
      if(op.action==="clear")doc.history=[];
      else doc.preferences.historyOff=op.action==="pause";
      continue;
    }
    if (op.type === "service-cost") {
      const costs = { ...doc.preferences.serviceCosts };
      const regional = readCosts(op.region, costs[op.region]);
      if (op.value === null) delete regional[op.key];
      else regional[op.key] = op.value;
      costs[op.region] = regional;
      doc.preferences.serviceCosts = costs;
      continue;
    }
    if (op.type === "plan") {
      const plans = { ...doc.preferences.plans };
      if (op.date === null) delete plans[op.key];
      else {
        if (!plans[op.key] && Object.keys(plans).length >= 500) throw Error("Remove an old plan to add another title.");
        plans[op.key] = op.date;
      }
      doc.preferences.plans = plans;
      continue;
    }
    if (op.type === "home") {
      doc.preferences.home = { ...resolveHome(doc.preferences.home), ...op.fields };
      continue;
    }
    if (op.type === "onboard") {
      doc.preferences.onboarded = true;
      continue;
    }
    if (op.type === "theme") {
      doc.preferences.theme = op.value;
      continue;
    }
    if (op.type === "service") {
      if (!op.import || doc.services[op.key] === undefined) doc.services[op.key] = op.value;
      continue;
    }
    const key =
        Object.keys(doc.entries).find((k) => sameTitle(doc.entries[k].title, op.title)) || titleKey(op.title),
      old = doc.entries[key];
    if (op.type === "film-place") {
      if (op.title.kind !== "movie" || (old && old.title.kind !== "movie") || old?.watched) continue;
      if (!op.place) {
        if (old?.filmPlace) {
          const entry = { ...old };
          delete entry.filmPlace;
          doc.entries[key] = entry;
        }
        continue;
      }
      const place = readFilmPlace(op.place);
      if (!place) throw Error("Check the film position.");
      if (!old && Object.keys(doc.entries).length >= 1500) throw Error("Your library is full.");
      doc.entries[key] = { ...(old ?? { title: op.title }), filmPlace: place };
      continue;
    }
    // A catalogue refresh may attach a provider ID to an existing saved title.
    if (old?.saved && !("import" in op && op.import) && titleKey(old.title) !== titleKey(op.title)) {
      const previous = "screen:" + titleKey(old.title);
      const record = doc.preferences.saveRecords?.[previous];
      if (record) {
        records()["screen:" + titleKey(op.title)] = record;
        delete records()[previous];
      }
    }
    if (op.type === "refresh") {
      if (old) doc.entries[key] = { ...old, title: op.title };
      continue;
    }
    const importing = "import" in op && op.import;
    const next: LibraryEntry = { ...old, title: importing && old ? old.title : op.title };
    if (op.type === "review") {
      if ("rating" in op.fields) next.rating = op.fields.rating;
      if ("note" in op.fields) next.note = op.fields.note;
      if (!old && Object.keys(doc.entries).length >= 1500) throw Error("Your library is full.");
      doc.entries[key] = next;
      continue;
    }
    if (op.type === "episode" || op.type === "tracking") {
      const progress: SeriesProgress = {
        tracking: old?.progress?.tracking ?? false,
        episodes: { ...old?.progress?.episodes },
      };
      if (op.type === "tracking") progress.tracking = op.value;
      else {
        progress.tracking = true;
        const season = { ...progress.episodes[String(op.season)] };
        for (const episode of op.episodes) season[String(episode)] = op.value;
        progress.episodes[String(op.season)] = season;
      }
      next.progress = progress;
      if (!old && Object.keys(doc.entries).length >= 1500) throw Error("Your library is full.");
      doc.entries[key] = next;
      continue;
    }
    // Replaying an older CSV must never discard current progress.
    if (op.import && next.filmPlace && op.fields.watched) continue;
    for (const field of ["saved", "watched", "liked", "hidden"] as const) {
      if (typeof op.fields[field] === "boolean" && (!op.import || next[field] === undefined))
        next[field] = op.fields[field];
    }
    if (next.watched) delete next.filmPlace;
    saved("screen:" + titleKey(next.title), !!old?.saved, !!next.saved, op.import);
    // Imported history must not make a title both liked and hidden.
    if (next.hidden && next.liked) next.liked = false;
    if (!old && Object.keys(doc.entries).length >= 1500)
      throw Error("Your library is full. Existing titles can still be updated.");
    doc.entries[key] = next;
  }
  return doc;
}
export function projectLibrary(doc: LibraryDocument) {
  const region = resolveRegion(doc.preferences?.region);
  const entries = Object.values(doc.entries).map(e => ({ ...e, title: titleForRegion(e.title, region) }));
  return {
    region,
    collections: readCollections(doc.preferences?.collections),
    followedPeople: readFollows(doc.preferences?.followedPeople),
    filterPresets: Object.values(doc.preferences?.filterPresets || {}).map(cleanPreset).filter((p): p is FilterPreset => !!p).slice(0, 12),
    recommendationMode: isRecommendationMode(doc.preferences?.recommendationMode) ? doc.preferences!.recommendationMode! : "balanced" as RecommendationMode,
    sharePerformance: doc.preferences?.sharePerformance === true,
    spoilerFree: doc.preferences?.spoilerFree === true,
    progressNotes: readProgressNotes(doc.preferences?.progressNotes),
    avatar: validProfilePhoto(doc.preferences?.avatar) ? doc.preferences!.avatar! : null,
    gamingEnabled: doc.preferences?.gaming === true,
    gamingPlatforms: gamePlatforms
      .filter((p) => doc.preferences?.gamePlatforms?.[p.id] === true)
      .map((p) => p.id),
    manga: cleanMangaCollection(doc.manga),
    games: cleanGameCollection(doc.games),
    dismissedPicks: readDismissedPicks(doc.preferences?.dismissedPicks),
    weeklyDigest: doc.preferences?.weeklyDigest === true,
    goals: readGoals(doc.preferences?.goals),
    gameProgress: readGameProgress(doc.preferences?.gameProgress),
    gameGuides: cleanGuideLibrary(doc.gameGuides),
    gameDetails: cleanGameSnapshots(doc.gameDetails),
    autoAvailability: doc.preferences?.autoAvailability !== false,
    seasonal: doc.preferences?.seasonal !== false,
    home: resolveHome(doc.preferences?.home),
    history:readHistory(doc.history), historyOff:doc.preferences?.historyOff===true,
    plans: doc.preferences?.plans || {},
    saveRecords: doc.preferences?.saveRecords || {},
    serviceCosts: readCosts(region, doc.preferences?.serviceCosts?.[region]),
    reviews: entries
      .filter((e) => e.rating || e.note)
      .map((e) => ({ title: e.title, rating: e.rating || null, note: e.note || "" })),
    onboarded: doc.preferences?.onboarded === true,
    filmPlaces: entries.flatMap(e => {
      const place = e.title.kind === "movie" && !e.watched && !e.hidden && readFilmPlace(e.filmPlace);
      return place ? [{ title: e.title, place }] : [];
    }),
    tracking: entries
      .filter((e) => e.progress?.tracking && e.title.kind === "series")
      .map((e) => ({ title: e.title, progress: e.progress! })),
    progressEntries: entries
      .filter((e) => e.progress)
      .map((e) => ({ title: e.title, progress: e.progress! })),
    theme: resolveTheme(doc.preferences?.theme),
    saved: entries
      .filter((e) => e.saved)
      .map((e) => e.title)
      .reverse(),
    selected: servicesForRegion(region).filter((s) => doc.services[s.key]).map((s) => s.key),
    feedback: entries
      .filter((e) => e.watched || e.liked || e.hidden)
      .map((e) => ({ title: e.title, watched: !!e.watched, liked: !!e.liked, hidden: !!e.hidden })),
  };
}
export function importOperations(
  saved: Title[],
  feedback: Feedback[],
  selected: string[],
): LibraryOperation[] {
  return [
    ...saved.map((title) => ({ type: "title" as const, title, fields: { saved: true }, import: true })),
    ...feedback.map((f) => ({
      type: "title" as const,
      title: f.title,
      fields: {
        ...(f.watched ? { watched: true } : {}),
        ...(f.liked ? { liked: true } : {}),
        ...(f.hidden ? { hidden: true } : {}),
      },
      import: true,
    })),
    ...selected.map((key) => ({ type: "service" as const, key, value: true, import: true })),
  ];
}
export function cleanTitle(value: any): Title | null {
  if (
    !value ||
    typeof value.id !== "string" ||
    !/^[-\w:]{1,100}$/.test(value.id) ||
    typeof value.name !== "string" ||
    !value.name.trim() ||
    !["movie", "series"].includes(value.kind)
  )
    return null;
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : undefined);
  const url = (v: unknown) =>
    typeof v === "string" && v.length < 1000 && v.startsWith("https://") ? v : undefined;
  return {
    upcomingRelease:
      value.upcomingRelease?.kind === "streaming" ||
      (value.kind === "series") === (value.upcomingRelease?.kind === "series")
        ? cleanUpcomingRelease(value.upcomingRelease)
        : undefined,
    availabilityRegion: resolveRegion(value.availabilityRegion),
    id: value.id,
    name: value.name.slice(0, 250),
    year: Number.isInteger(value.year) ? value.year : null,
    kind: value.kind,
    genres: Array.isArray(value.genres)
      ? value.genres
          .filter((g: unknown) => typeof g === "string")
          .slice(0, 12)
          .map((g: string) => g.slice(0, 80))
      : [],
    summary: text(value.summary, 2500) || "",
    poster: url(value.poster) || null,
    backdrop: url(value.backdrop) || null,
    runtime: Number.isFinite(value.runtime) && value.runtime > 0 ? Math.min(value.runtime, 10000) : null,
    originalLanguage:
      typeof value.originalLanguage === "string" && /^[a-z]{2}$/.test(value.originalLanguage)
        ? value.originalLanguage
        : undefined,
    rating: Number.isFinite(value.rating) ? value.rating : null,
    voteCount: Number.isFinite(value.voteCount) ? value.voteCount : undefined,
    tmdbId: Number.isSafeInteger(value.tmdbId) && value.tmdbId > 0 ? value.tmdbId : undefined,
    tvmazeId: Number.isSafeInteger(value.tvmazeId) && value.tvmazeId > 0 ? value.tvmazeId : undefined,
    imdbId: typeof value.imdbId === "string" && /^tt\d+$/.test(value.imdbId) ? value.imdbId : undefined,
    sourceUrl: url(value.sourceUrl),
    officialUrl: url(value.officialUrl),
    availabilitySource: url(value.availabilitySource),
    checked: text(value.checked, 40),
    live: value.live === true,
    dataSource: ["tmdb", "tvmaze", "watchmode"].includes(value.dataSource) ? value.dataSource : undefined,
    offers: Array.isArray(value.offers)
      ? value.offers
          .filter(
            (o: any) =>
              o &&
              typeof o.name === "string" &&
              typeof o.key === "string" &&
              ["sub", "free", "rent", "buy"].includes(o.type) &&
              url(o.url),
          )
          .slice(0, 20)
          .map((o: any) => ({
            name: o.name.slice(0, 100),
            key: o.key.slice(0, 100),
            type: o.type,
            url: o.url,
            linkKind: o.linkKind === "direct" ? "direct" : "guide",
            price: Number.isFinite(o.price) ? o.price : null,
          }))
      : [],
  };
}
export function validateMutation(body: any): { revision: number; mutation: Mutation } | null {
  if (
    !body ||
    !Number.isSafeInteger(body.revision) ||
    body.revision < 0 ||
    typeof body.id !== "string" ||
    !/^[-\w]{12,80}$/.test(body.id) ||
    (body.undoOf !== undefined && (typeof body.undoOf !== "string" || !/^[-\w]{12,80}$/.test(body.undoOf) || body.undoOf === body.id)) ||
    (body.undoOf !== undefined && body.undoBase !== null && (typeof body.undoBase !== "string" || !/^[-\w]{12,80}$/.test(body.undoBase))) ||
    !Array.isArray(body.operations) ||
    body.operations.length < 1 ||
    body.operations.length > 100
  )
    return null;
  const operations: LibraryOperation[] = [];
  for (const op of body.operations) {
    if (op?.type === "region") { if (!isRegion(op.value)) return null; operations.push({ type: "region", value: op.value }); continue; }
    if(op?.type==="manga-progress"){const manga=cleanManga(op.manga);if(!manga||(op.fields!==null&&!validMangaFields(op.fields)))return null;operations.push({type:"manga-progress",manga,fields:op.fields});continue;}
    if (op?.type === "smart-collection") {
      if (!collectionId(op.id) || !collectionName(op.name) || !validRules(op.rules) ||
          (op.action !== "create" && op.action !== "edit")) return null;
      operations.push({ type: "smart-collection", action: op.action, id: op.id, name: op.name.trim(), rules: op.rules });
      continue;
    }
    if(op?.type === "collection") {
      if(!collectionId(op.id)||!["create","rename","delete"].includes(op.action)||(op.action!=="delete"&&!collectionName(op.name)))return null;
      operations.push({type:"collection",id:op.id,action:op.action,...(op.action!=="delete"?{name:op.name.trim()}:{})});continue;
    }
    if(op?.type === "collection-member") {
      if(!collectionId(op.id)||typeof op.key!=="string"||!/^[-\w:]{1,150}$/.test(op.key)||["__proto__","prototype","constructor"].includes(op.key)||typeof op.value!=="boolean")return null;
      operations.push({type:"collection-member",id:op.id,key:op.key,value:op.value});continue;
    }

    if(op?.type==="person-follow"){
      const person=cleanFollowPerson(op.person);
      if(!person||typeof op.value!=="boolean"||!Number.isSafeInteger(op.at)||op.at<1||op.at>Date.now()+60000)return null;
      operations.push({type:"person-follow",person,value:op.value,at:op.at});continue;
    }
    if(op?.type==="person-preferences"){
      if(!Number.isSafeInteger(op.id)||op.id<1||op.id>2147483647||!validPersonPreferences(op.fields)||!Number.isSafeInteger(op.at)||op.at<1||op.at>Date.now()+60000)return null;
      operations.push({type:"person-preferences",id:op.id,fields:op.fields,at:op.at});continue;
    }
    if (op?.type === "filter-preset") {
      if (typeof op.id !== "string" || !/^[a-f\d-]{36}$/i.test(op.id)) return null;
      const value = op.value === null ? null : cleanPreset(op.value);
      if (op.value !== null && (!value || value.id !== op.id)) return null;
      operations.push({ type: "filter-preset", id: op.id, value }); continue;
    }
    if (op?.type === "recommendation-mode") {
      if (!isRecommendationMode(op.value)) return null;
      operations.push({ type: "recommendation-mode", value: op.value }); continue;
    }
    if (op?.type === "weekly-digest") {
      if (typeof op.value !== "boolean") return null;
      operations.push({ type: "weekly-digest", value: op.value });
      continue;
    }
    if (op?.type === "goals") {
      if (op.onlyMissing !== undefined && op.onlyMissing !== true) return null;
      const change = op.onlyMissing ? copyTargets(op.year, op.fields) : goalChange(op.year, op.fields);
      if (!change) return null;
      operations.push(change);
      continue;
    }
    if (op?.type === "film-place") {
      const title = cleanTitle(op.title);
      const place = readFilmPlace(op.place);
      if (title?.kind !== "movie" || (!place && op.place !== null)) return null;
      if (place && title.runtime && place.minutes >= title.runtime && !body.undoOf) return null;
      operations.push({ type: "film-place", title, place });
      continue;
    }
    if (op?.type === "game-progress") {
      const change = gameProgressChange(op.id, op.fields);
      if (!change) return null;
      operations.push(change);
      continue;
    }
    if (op?.type === "progress-note") {
      const change = cleanNoteChange(op);
      if (!change) return null;
      operations.push(change);
      continue;
    }
    if (op?.type === "spoiler-free") {
      if (typeof op.value !== "boolean") return null;
      operations.push({ type: "spoiler-free", value: op.value }); continue;
    }
    if (op?.type === "share-performance") {
      if (typeof op.value !== "boolean") return null;
      operations.push({ type: "share-performance", value: op.value }); continue;
    }
    if (op?.type === "avatar") {
      if (op.value !== null && !validProfilePhoto(op.value)) return null;
      operations.push({ type: "avatar", value: op.value });
      continue;
    }
    if (op?.type === "guide-progress") {
      const guide = guides.find(g => g.id === op.guide);
      if (!guide || !validProgress(guide, op.values) ||
          (op.replace !== undefined && typeof op.replace !== "boolean")) return null;
      operations.push({ type: "guide-progress", guide: guide.id, values: op.values, replace: op.replace === true });
      continue;
    }
    if (op?.type === "dismiss-pick") {
      if (!validPickKey(op.key) || typeof op.value !== "boolean") return null;
      operations.push({ type: "dismiss-pick", key: op.key, value: op.value });
      continue;
    }
    if (op?.type === "gaming") {
      if (typeof op.value !== "boolean") return null;
      operations.push({ type: "gaming", value: op.value });
      continue;
    }
    if (op?.type === "game-platform") {
      if (!isGamePlatform(op.key) || typeof op.value !== "boolean") return null;
      operations.push({ type: "game-platform", key: op.key, value: op.value });
      continue;
    }
    if (op?.type === "game-status") {
      if (!isGameId(op.id) || (op.value !== null && !isGameStatus(op.value))) return null;
      const game = op.game === undefined ? undefined : cleanGameSnapshot(op.game);
      if (op.game !== undefined && (!game || game.id !== op.id)) return null;
      operations.push({ type: "game-status", id: op.id, value: op.value, ...(game ? { game } : {}) });
      continue;
    }
    if (op?.type === "auto-availability") {
      if (typeof op.value !== "boolean") return null;
      operations.push({ type: "auto-availability", value: op.value });
      continue;
    }
    if (op?.type === "seasonal") {
      if (typeof op.value !== "boolean") return null;
      operations.push({ type: "seasonal", value: op.value });
      continue;
    }
    if (op?.type === "refresh") {
      const title = cleanTitle(op.title);
      if (!title) return null;
      operations.push({ type: "refresh", title });
      continue;
    }
    if(op?.type==="history"){
      if(!["pause","resume","clear"].includes(op.action))return null;
      operations.push({type:"history",action:op.action});continue;
    }
    if (op?.type === "service-cost") {
      if (!isRegion(op.region) || !servicesForRegion(op.region).some(service => service.key === op.key)) return null;
      const value = cleanCost(op.value);
      if (op.value !== null && !value) return null;
      operations.push({ type: "service-cost", region: op.region, key: op.key, value });
      continue;
    }
    if (op?.type === "rescue-remove") {
      if (typeof op.key !== "string" || !/^(screen|game|manga):[a-zA-Z0-9._:-]{1,160}$/.test(op.key) ||
          (op.savedOn !== null && (typeof op.savedOn !== "string" || !validCalendarDate(op.savedOn)))) return null;
      operations.push({ type: "rescue-remove", key: op.key, savedOn: op.savedOn });
      continue;
    }
    if (op?.type === "rescue") {
      if (typeof op.key !== "string" || !/^(screen|game|manga):[a-zA-Z0-9._:-]{1,160}$/.test(op.key) ||
          (op.until !== null && (typeof op.until !== "string" || !validCalendarDate(op.until))) ||
          (op.restoreDate !== undefined && (!body.undoOf || typeof op.restoreDate !== "string" || !validCalendarDate(op.restoreDate))))
        return null;
      operations.push({ type: "rescue", key: op.key, until: op.until, ...(op.restoreDate && { restoreDate: op.restoreDate }) });
      continue;
    }
    if (op?.type === "plan") {
      if (typeof op.key !== "string" || !/^(screen|game|manga):[a-zA-Z0-9._:-]{1,160}$/.test(op.key)) return null;
      if (op.date !== null && (typeof op.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(op.date) ||
          !Number.isFinite(Date.parse(op.date)) || new Date(op.date).toISOString().slice(0, 10) !== op.date)) return null;
      operations.push({ type: "plan", key: op.key, date: op.date });
      continue;
    }
    if (op?.type === "home") {
      const fields = migrateHomePatch(op.fields);
      if (!validHomePatch(fields)) return null;
      operations.push({ type: "home", fields });
      continue;
    }
    if (op?.type === "review") {
      const title = cleanTitle(op.title),
        fields = op.fields;
      if (
        !title ||
        !fields ||
        typeof fields !== "object" ||
        Array.isArray(fields) ||
        !Object.keys(fields).length
      )
        return null;
      for (const key of Object.keys(fields)) {
        if (key === "rating") {
          if (
            fields.rating !== null &&
            (!Number.isInteger(fields.rating) || fields.rating < 1 || fields.rating > 5)
          )
            return null;
        } else if (key === "note") {
          if (typeof fields.note !== "string" || fields.note.length > 2000) return null;
        } else return null;
      }
      operations.push({ type: "review", title, fields });
      continue;
    }
    if (op?.type === "onboard") {
      if (op.value !== true) return null;
      operations.push({ type: "onboard", value: true });
      continue;
    }
    if (op?.type === "episode" || op?.type === "tracking") {
      const title = cleanTitle(op.title);
      if (!title || title.kind !== "series" || !title.tmdbId || typeof op.value !== "boolean") return null;
      if (op.type === "tracking") {
        operations.push({ type: "tracking", title, value: op.value });
        continue;
      }
      if (
        !Number.isInteger(op.season) ||
        op.season < 0 ||
        op.season > 1000 ||
        !Array.isArray(op.episodes) ||
        !op.episodes.length ||
        op.episodes.length > 250 ||
        !op.episodes.every(validEpisodeNumber)
      )
        return null;
      operations.push({
        type: "episode",
        title,
        season: op.season,
        episodes: [...new Set<number>(op.episodes)],
        value: op.value,
      });
      continue;
    }
    if (op?.type === "theme") {
      if (!isTheme(op.value)) return null;
      operations.push({ type: "theme", value: op.value });
      continue;
    }
    if (op?.type === "service" && services.some((s) => s.key === op.key) && typeof op.value === "boolean") {
      operations.push({ type: "service", key: op.key, value: op.value, import: op.import === true });
      continue;
    }
    if (op?.type !== "title" || !op.fields || typeof op.fields !== "object") return null;
    const title = cleanTitle(op.title);
    if (!title) return null;
    const fields: Partial<Record<"saved" | "watched" | "liked" | "hidden", boolean>> = {};
    for (const key of Object.keys(op.fields)) {
      if (!["saved", "watched", "liked", "hidden"].includes(key) || typeof op.fields[key] !== "boolean")
        return null;
      fields[key as keyof typeof fields] = op.fields[key];
    }
    if (!Object.keys(fields).length) return null;
    operations.push({ type: "title", title, fields, import: op.import === true });
  }
  return { revision: body.revision, mutation: { id: body.id, operations, ...(validStamp(body)?{at:body.at,day:body.day}:{}), ...(body.undoOf ? { undoOf: body.undoOf, undoBase: body.undoBase } : {}) } };
}

export function setupOperations(selected: string[], theme: ThemeId, gaming: boolean, region: Region = "GB"): LibraryOperation[] {
  return [
    { type: "region", value: region },
    ...services.map((s) => ({ type: "service" as const, key: s.key, value: selected.includes(s.key) })),
    { type: "theme", value: theme },
    { type: "gaming", value: gaming },
    { type: "onboard", value: true },
  ];
}
