import { importChanges, type Destination } from "./library-import";
import type { ServiceCost } from "./subscriptions";
import type { Region } from "./region";
import type {Manga,MangaProgress} from "./manga-state";
"use client";
import { canSchedule, type Change } from "./evening-plans";
import {episodeKey} from "./episode-plans";
import {activityStamp} from "./activity-history";
import { copyTargets, goalChange, type GoalPatch, type Targets } from "./entertainment-goals";
import { readFilmPlace, type FilmPlace } from "./film-progress";
import { gameProgressChange, type StatPatch } from "./game-progress";
import { cleanNoteChange, type NotePoint } from "./progress-notes";
import type { ShelfItem } from "./scene-shelf";
import type { SmartRules } from "./smart-collections";
import {newCollectionId} from "./collections";
import type { FilterPreset, RecommendationMode } from "./filter-presets";
import type { Person } from "./people";
import type { PersonPreferences } from "./people-following";
import type { Guide, GuideProgress } from "./game-guides";
import { isRemoteGameId, type GamePlatform, type GameStatus, type Game } from "./gaming-state";
import { useEffect, useRef, useState } from "react";
import { services, sameTitle, type Title } from "./catalogue";
import { readFeedback, type FeedbackAction } from "./preferences";
import { sceneFetch } from "./auth/client";
import { assertSessionBoundary, sessionBoundary } from "./auth/session-boundary";
import { type HomePreferences } from "./home-preferences";
import { type ReviewFields } from "./library-state";
import { type ThemeId } from "./themes";
import {
  titleKey,
  applyOperations,
  applyMutation,
  canUndoMutation,
  setupOperations,
  emptyLibrary,
  importOperations,
  projectLibrary,
  validateMutation,
  type LibraryDocument,
  type LibraryOperation,
  type Mutation,
} from "./library-state";
type Account = { id: string; role: string };
// Only the local queue needs the dates a person reviewed. The server still
// receives normal, revision-checked calendar operations.
type Pending = Mutation & { evenings?: Change[] };
type Envelope = { base: LibraryDocument; revision: number; pending: Pending[] };
type Reply = { document: LibraryDocument; revision: number; userId: string; error?: string; undoSkipped?: boolean };
const empty = (): Envelope => ({ base: emptyLibrary(), revision: 0, pending: [] });
const mutation = (operations: LibraryOperation[]): Mutation => ({
  id:
    typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join(
          "",
        ),
  operations,
});
function visible(e: Envelope) {
  return e.pending.reduce((doc, batch) =>
    batch.evenings && !canSchedule(doc.preferences?.plans || {}, batch.evenings)
      ? doc : applyMutation(doc, batch), e.base);
}
function stored(key: string): Envelope | null {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "null");
    return value?.base?.entries &&
      value.base.services &&
      Array.isArray(value.base.receipts) &&
      Array.isArray(value.pending) &&
      Number.isSafeInteger(value.revision)
      ? value
      : null;
  } catch {
    return null;
  }
}
function initial(account: Account): Envelope {
  if (account.role !== "owner") return empty();
  try {
    if (localStorage.getItem("scene.legacy-imported")) return empty();
  } catch {}
  let saved: Title[] = [],
    selected: string[] = [];
  try {
    const a = JSON.parse(localStorage.getItem("scene.watchlist.v1") || "[]"),
      b = JSON.parse(localStorage.getItem("scene.services.v1") || "[]");
    if (Array.isArray(a)) saved = a.slice(0, 300);
    if (Array.isArray(b)) selected = b.filter((k) => services.some((s) => s.key === k));
  } catch {}
  const valid: LibraryOperation[] = [];
  for (const operation of importOperations(saved, readFeedback(), selected)) {
    const checked = validateMutation({ revision: 0, id: "local-import-check", operations: [operation] });
    if (checked) valid.push(...checked.mutation.operations);
  }
  const pending: Mutation[] = [];
  for (let i = 0; i < valid.length; i += 50) pending.push(mutation(valid.slice(i, i + 50)));
  return { ...empty(), pending };
}
export function useLibrarySync(account: Account) {
  const storageKey = "scene.library." + account.id,
    envelope = useRef<Envelope>(empty()),
    running = useRef(false),
    mounted = useRef(false),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null),
    runRef = useRef<() => void>(() => {});
  const undo = useRef<{ id: string; before: string | null; userId: string; epoch: number; operations: LibraryOperation[] } | null>(null);
  const [undoNotice, setUndoNotice] = useState("");
  const [, render] = useState(0),
    [ready, setReady] = useState(false),
    [loaded, setLoaded] = useState(false),
    [status, setStatus] = useState("connecting"),
    [message, setMessage] = useState(""),
    [storageWarning, setStorageWarning] = useState(false);
  function persist() {
    if (!mounted.current || sessionBoundary().userId !== account.id) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(envelope.current));
      setStorageWarning(false);
    } catch {
      setStorageWarning(true);
    }
    render((n) => n + 1);
  }
  async function request(method: "GET" | "POST", body?: unknown) {
    const started = sessionBoundary();
    const r = await sceneFetch(
      "/api/library",
      {
        method,
        headers: method === "POST" ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(20000),
      },
      account.id,
    );
    const data = (await r.json()) as Reply;
    assertSessionBoundary(started);
    if ((r.ok || r.status === 409) && data.userId !== account.id)
      throw Error("Your sign-in changed. Reload Scene to continue.");
    return { r, data };
  }
  // Another tab may advance the same account while a request is in flight.
  function acceptSnapshot(data: Reply) {
    const current = envelope.current;
    const base = data.revision >= current.revision ? data.document : current.base;
    envelope.current = {
      base,
      revision: Math.max(data.revision, current.revision),
      pending: current.pending.filter(m => !base.receipts.includes(m.id) && !data.document.receipts.includes(m.id)),
    };
  }
  async function sync() {
    if (running.current || !mounted.current) return;
    if (!navigator.onLine) {
      setStatus("offline");
      return;
    }
    running.current = true;
    setMessage("");
    setStatus(envelope.current.pending.length ? "saving" : "connecting");
    try {
      const first = await request("GET");
      if (!mounted.current) return;
      if (!first.r.ok) throw Error(first.data.error || "Your library could not load.");
      if (first.data.userId !== account.id) throw Error("Your sign-in changed. Reload Scene to continue.");
      setLoaded(true);
      acceptSnapshot(first.data);
      persist();
      let conflicts = 0;
      while (envelope.current.pending.length && mounted.current) {
        setStatus("saving");
        const current = envelope.current;
        const { evenings, ...batch } = current.pending[0];
        if (evenings && !canSchedule(current.base.preferences?.plans || {}, evenings)) {
          current.pending = current.pending.filter(m => m.id !== batch.id && m.undoOf !== batch.id);
          if (undo.current?.id === batch.id) undo.current = null;
          setUndoNotice("Your calendar changed on another device. Review your evenings again.");
          persist();
          continue;
        }
        const { r, data } = await request("POST", { revision: current.revision, ...batch });
        if (!mounted.current) return;
        if (r.status === 409) {
          if (++conflicts > 5) throw Error("Your library is busy on another device. Try syncing again.");
          acceptSnapshot(data);
          persist();
          continue;
        }
        if (!r.ok) throw Error(data.error || "Your changes could not sync.");
        if (data.userId !== account.id) throw Error("Your sign-in changed. Reload Scene to continue.");
        acceptSnapshot(data);
        if (batch.undoOf) setUndoNotice(data.undoSkipped
          ? "Undo was not applied because your library changed. Your newer changes are safe."
          : "Change undone");
        persist();
        conflicts = 0;
      }
      if (mounted.current) setStatus("saved");
    } catch (e) {
      if (mounted.current) {
        setStatus(navigator.onLine ? "error" : "offline");
        setMessage(e instanceof Error ? e.message : "Your changes will sync when the connection returns.");
      }
    } finally {
      running.current = false;
    }
  }
  runRef.current = () => void sync();
  useEffect(() => {
    mounted.current = true;
    undo.current = null;
    setUndoNotice("");
    envelope.current = stored(storageKey) || initial(account);
    persist();
    try {
      if (account.role === "owner" && localStorage.getItem(storageKey))
        localStorage.setItem("scene.legacy-imported", account.id);
    } catch {}
    setReady(true);
    runRef.current();
    const resume = () => {
      if (document.visibilityState === "visible") runRef.current();
    };
    const storage = (e: StorageEvent) => {
      if (e.key !== storageKey) return;
      const incoming = stored(storageKey);
      if (!incoming) return;
      const current = envelope.current,
        base = incoming.revision > current.revision ? incoming : current,
        ids = new Set<string>();
      const pending = [...incoming.pending, ...current.pending].filter((m) => {
        if (ids.has(m.id) || base.base.receipts.includes(m.id)) return false;
        ids.add(m.id);
        return true;
      });
      envelope.current = { ...base, pending };
      render((n) => n + 1);
      runRef.current();
    };
    window.addEventListener("online", resume);
    window.addEventListener("focus", resume);
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("storage", storage);
    const poll = setInterval(resume, 60000);
    return () => {
      mounted.current = false;
      clearInterval(poll);
      if (timer.current) clearTimeout(timer.current);
      window.removeEventListener("online", resume);
      window.removeEventListener("focus", resume);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("storage", storage);
    };
  }, [account.id]);
  function enqueue(operations: LibraryOperation[], inverse?: LibraryOperation[], undoOf?: string, undoBase?: string | null, evenings?: Change[]) {
    if (!mounted.current || sessionBoundary().userId !== account.id) return false;
    let before: string | null;
    try {
      const current = visible(envelope.current);
      before = current.receipts.at(-1) ?? null;
      const next = applyOperations(current, operations);
      // Restore the original age on a receipt-guarded Undo, including games and manga.
      if (inverse && current.preferences?.saveRecords !== next.preferences?.saveRecords &&
          !operations.some(op => op.type === "rescue")) {
        for (const [key, record] of Object.entries(current.preferences?.saveRecords || {})) {
          if (!next.preferences?.saveRecords?.[key]) {
            inverse = [...inverse, { type: "rescue", key, until: record.snoozedUntil ?? null, restoreDate: record.savedOn }];
          }
        }
      }
    } catch (e) {
      setMessage((e as Error).message);
      setStatus("error");
      return false;
    }
    const batch = { ...mutation(operations), ...activityStamp(), ...(evenings ? { evenings } : {}), ...(undoOf ? { undoOf, undoBase } : {}) };
    undo.current = inverse?.length ? { id: batch.id, before, userId: account.id, epoch: sessionBoundary().epoch, operations: inverse } : null;
    setUndoNotice("");
    envelope.current = { ...envelope.current, pending: [...envelope.current.pending, batch] };
    persist();
    setStatus(navigator.onLine ? "saving" : "offline");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => runRef.current(), 250);
    return true;
  }
  // An import is a confirmed, online write. Never replay a reviewed selection
  // against a newer library or leave a failed batch in the offline queue.
  async function importTitles(titles: Title[], field: Destination, revision: number) {
    const current = envelope.current;
    if (!mounted.current || sessionBoundary().userId !== account.id || !loaded ||
        current.pending.length || running.current || !navigator.onLine)
      throw Error("Wait for your library to sync, then try again.");
    const changed = "Your library changed. Review the selection again.";
    if (revision !== current.revision) throw Error(changed);
    const batch = mutation(importChanges(titles, Object.values(current.base.entries), field));
    if (new TextEncoder().encode(JSON.stringify(batch)).length > 740000)
      throw Error("Choose fewer titles for this import.");
    running.current = true;
    setStatus("saving");
    try {
      const { r, data } = await request("POST", { revision, ...batch });
      if (!mounted.current || sessionBoundary().userId !== account.id) throw Error("Sign in again.");
      if (!r.ok && r.status !== 409) throw Error(data.error || "Could not import. Try again.");
      acceptSnapshot(data);
      persist();
      if (r.status === 409) throw Error(changed);
      if (undo.current && !canUndoMutation(envelope.current.base, undo.current.id, undo.current.before))
        undo.current = null;
    } finally {
      running.current = false;
      if (mounted.current && sessionBoundary().userId === account.id) {
        if (envelope.current.pending.length) runRef.current();
        else setStatus(navigator.onLine ? "saved" : "offline");
      }
    }
  }
  function undoLastChange() {
    const record = undo.current, boundary = sessionBoundary();
    if (!record || record.userId !== account.id || boundary.userId !== account.id || record.epoch !== boundary.epoch ||
        !canUndoMutation(visible(envelope.current), record.id, record.before)) {
      undo.current = null;
      setUndoNotice("Undo is no longer available. Your newer changes are safe.");
      return false;
    }
    enqueue(record.operations, undefined, record.id, record.before);
    return true;
  }
  return {
    canUndo: Boolean(undo.current && undo.current.userId === account.id && undo.current.epoch === sessionBoundary().epoch &&
      canUndoMutation(visible(envelope.current), undo.current.id, undo.current.before)),
    undoFilm: undo.current?.operations.find(op => op.type === "film-place")?.title,
    undoLastChange,
    undoNotice,
    clearUndo: () => { undo.current = null; },
    ...projectLibrary(visible(envelope.current)),
    followPerson: (person: Person, value: boolean) => enqueue([{type:"person-follow",person,value,at:Date.now()}]),
    setPersonPreferences: (id: number, fields: PersonPreferences) => enqueue([{type:"person-preferences",id,fields,at:Date.now()}]),
    markPeopleUpdatesSeen: (ids: number[]) => {const at=Date.now();enqueue(ids.slice(0,20).map(id=>({type:"person-preferences" as const,id,fields:{seenThrough:at},at})));},
    createCollection: (name:string) => {const id=newCollectionId();enqueue([{type:"collection",id,action:"create",name}]);return id;},
    saveSmartCollection: (name: string, rules: SmartRules, existingId?: string) => {
      const id = existingId || newCollectionId();
      const saved = enqueue([{ type: "smart-collection", action: existingId ? "edit" : "create", id, name, rules }]);
      return saved ? id : null;
    },
    renameCollection: (id:string,name:string) => enqueue([{type:"collection",id,action:"rename",name}]),
    deleteCollection: (id:string) => enqueue([{type:"collection",id,action:"delete"}]),
    collectionMember: (id:string,key:string,value:boolean) => enqueue([{type:"collection-member",id,key,value}]),
    setFilterPreset: (id: string, value: FilterPreset | null) => enqueue([{ type: "filter-preset", id, value }]),
    setRecommendationMode: (value: RecommendationMode) => enqueue([{ type: "recommendation-mode", value }]),
    setWeeklyDigest: (value: boolean) => enqueue([{ type: "weekly-digest", value }]),
    copyGoals: (year: number, fields: Targets) => {
      const change = copyTargets(year, fields);
      return !!change && enqueue([change]);
    },
    setGoals: (year: number, fields: GoalPatch) => {
      const change = goalChange(year, fields);
      return !!change && enqueue([change]);
    },
    setGameProgress: (id: string, fields: StatPatch) => {
      const change = gameProgressChange(id, fields);
      return !!change && enqueue([change]);
    },
    setProgressNote: (point: NotePoint, text: string | null) => {
      const change = cleanNoteChange({ point, text });
      return !!change && enqueue([change]);
    },
    setSpoilerFree: (value: boolean) => enqueue([{ type: "spoiler-free", value }]),
    setSharePerformance: (value: boolean) => enqueue([{ type: "share-performance", value }]),
    controlHistory:(action:"clear"|"pause"|"resume")=>enqueue([{type:"history",action}]),
    setServiceCost: (region: Region, key: string, value: ServiceCost | null) =>
      enqueue([{ type: "service-cost", region, key, value }]),
    scheduleEvenings: (changes: Change[]) => {
      if (!canSchedule(visible(envelope.current).preferences?.plans || {}, changes)) return false;
      return enqueue(
        changes.map(({ key, date }) => ({ type: "plan", key, date })),
        changes.map(({ key, previous }) => ({ type: "plan", key, date: previous })),
        undefined, undefined, changes
      );
    },
    addPlans: (dates: { key: string; date: string }[]) => {
      const existing = visible(envelope.current).preferences?.plans;
      if (!dates.length || dates.length > 100 || new Set(dates.map(d=>d.key)).size !== dates.length || dates.some(d => existing?.[d.key])) return false;
      return enqueue(dates.map(d => ({ type: "plan", ...d })),
        dates.map(d => ({ type: "plan", key: d.key, date: null })));
    },
    removeRescue: (item: ShelfItem, savedOn: string | null) => {
      const restore: LibraryOperation = item.format === "game"
        ? { type: "game-status", id: item.game.id, value: item.status, ...(isRemoteGameId(item.game.id) && { game: item.game }) }
        : item.format === "manga" ? { type: "manga-progress", manga: item.manga, fields: item.progress }
        : { type: "title", title: item.title, fields: { saved: true } };
      return enqueue([{ type: "rescue-remove", key: item.key, savedOn }], [restore]);
    },
    snoozeRescue: (key: string, until: string) => {
      const previous = visible(envelope.current).preferences?.saveRecords?.[key]?.snoozedUntil;
      return enqueue([{ type: "rescue", key, until }], [{ type: "rescue", key, until: previous ?? null }]);
    },
    plan: (key: string, date: string | null) => enqueue([{type: "plan", key, date}],
      [{type: "plan", key, date: visible(envelope.current).preferences?.plans?.[key] ?? null}]),
    updateManga: (manga: Manga, fields: Partial<MangaProgress> | null) => {
      const previous = visible(envelope.current).manga?.[manga.id];
      return enqueue([{type:"manga-progress", manga, fields}],
        [{type:"manga-progress", manga: previous?.manga || manga, fields: previous?.progress || null}]);
    },
    addFavourites: (titles: Title[]) => enqueue(titles.map(title => ({ type: "title" as const, title, fields: { liked: true, hidden: false } }))),
    setAvatar: (value: string | null) => enqueue([{ type: "avatar", value }]),
    setGuideProgress: (guide: Guide["id"], values: GuideProgress, replace = false) =>
      enqueue([{ type: "guide-progress", guide, values, replace }]),
    setGaming: (value: boolean) => enqueue([{ type: "gaming", value }]),
    dismissPick: (key: string, value: boolean) => enqueue([{ type: "dismiss-pick", key, value }]),
    setGamePlatform: (key: GamePlatform, value: boolean) => enqueue([{ type: "game-platform", key, value }]),
    setGameStatus: (id: string, value: GameStatus | null, game?: Game) => {
      const doc = visible(envelope.current), previous = doc.gameDetails?.[id];
      return enqueue([{ type: "game-status", id, value, ...(isRemoteGameId(id) && game ? { game } : {}) }],
        [{type: "game-status", id, value: doc.games?.[id] ?? null, ...(previous ? { game: previous } : {})}]);
    },
    ready,
    loaded,
    importTitles,
    importRevision: envelope.current.revision,
    importEntries: Object.values(envelope.current.base.entries),
    status,
    message,
    storageWarning,
    pending: envelope.current.pending.length,
    syncNow: () => runRef.current(),
    refreshTitles: (titles: Title[]) => enqueue(titles.map((title) => ({ type: "refresh" as const, title }))),
    setAutoAvailability: (value: boolean) => enqueue([{ type: "auto-availability", value }]),
    setSeasonal: (value: boolean) => enqueue([{ type: "seasonal", value }]),
    setRegion: (value: Region) => enqueue([{ type: "region", value }]),
    setHome: (fields: Partial<HomePreferences>) => enqueue([{ type: "home", fields }]),
    review: (title: Title, fields: ReviewFields) => enqueue([{ type: "review", title, fields }]),
    completeSetup: (selected: string[], theme: ThemeId, gaming: boolean, region: Region = "GB") =>
      enqueue(setupOperations(selected, theme, gaming, region)),
    track: (title: Title, value: boolean) => {
      const previous = Object.values(visible(envelope.current).entries).find(e => sameTitle(e.title,title))?.progress?.tracking ?? false;
      return enqueue([{ type: "tracking", title, value }], [{type:"tracking", title, value: previous}]);
    },
    episode: (title: Title, season: number, episodes: number[], value: boolean) => {
      const entry = Object.values(visible(envelope.current).entries).find(e => sameTitle(e.title, title));
      const changed = episodes.filter(n => Boolean(entry?.progress?.episodes[String(season)]?.[String(n)]) !== value);
      if (!changed.length) return;
      const chunks = Array.from({ length: Math.ceil(changed.length / 250) }, (_, i) => changed.slice(i * 250, (i + 1) * 250));
      // Free calendar slots on completion. An Undo restores the original dates.
      const plans = visible(envelope.current).preferences?.plans;
      const completed = value && plans ? changed.map(n => episodeKey("screen:" + titleKey(title), season, n))
        .filter(key => plans[key]).slice(0, Math.max(0, 99 - chunks.length)) : [];
      enqueue([
        ...chunks.map(episodes => ({ type: "episode" as const, title, season, episodes, value })),
        ...completed.map(key => ({ type: "plan" as const, key, date: null })),
      ], [
        ...completed.map(key => ({ type: "plan" as const, key, date: plans![key] })),
        ...chunks.map(episodes => ({ type: "episode" as const, title, season, episodes, value: !value })),
        { type: "tracking", title, value: entry?.progress?.tracking ?? false },
      ]);
    },
    setTheme: (value: ThemeId) => enqueue([{ type: "theme", value }]),
    setFilmPlace: (title: Title, place: FilmPlace | null) => {
      const current = Object.values(visible(envelope.current).entries).find(e => sameTitle(e.title, title));
      if (title.kind !== "movie" || current?.watched || current?.hidden ||
          (place && (!readFilmPlace(place) || (title.runtime && place.minutes >= title.runtime)))) return false;
      return enqueue([{ type: "film-place", title, place }]);
    },
    save: (title: Title, value: boolean) => {
      const saved = Object.values(visible(envelope.current).entries).some(e => sameTitle(e.title, title) && e.saved);
      enqueue([{ type: "title", title, fields: { saved: value } }], saved && !value
        ? [{ type: "title", title, fields: { saved: true } }] : undefined);
    },
    service: (key: string, value: boolean) => enqueue([{ type: "service", key, value }]),
    activity: (title: Title, fields: Partial<Record<FeedbackAction, boolean>>) => {
      const place = fields.watched && title.kind === "movie"
        ? Object.values(visible(envelope.current).entries).find(e => sameTitle(e.title, title))?.filmPlace
        : undefined;
      return enqueue([{ type: "title", title, fields }], place ? [
        { type: "title", title, fields: { watched: false } },
        { type: "film-place", title, place },
      ] : undefined);
    },
  };
}
