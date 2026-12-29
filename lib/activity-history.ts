import { sameTitle, type Title } from "./catalogue";
import type { LibraryDocument, Mutation } from "./library-state";
import { validCalendarDate } from "./episode-calendar";

export type MomentKind = "films" | "series" | "episodes" | "chapters" | "games" | "started";
export type Moment = { id: string; at: number; day: string; key: string; kind: MomentKind; amount: number };
export function activityStamp(now = new Date()) {
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return { at: now.getTime(), day: local.toISOString().slice(0, 10) };
}
export function validStamp(value: { at?: number; day?: string }) {
  return (
    typeof value.at === "number" &&
    Number.isSafeInteger(value.at) &&
    value.at > 0 &&
    value.at <= Date.now() + 600000 &&
    typeof value.day === "string" &&
    validCalendarDate(value.day) &&
    Math.abs(value.at - Date.parse(value.day + "T12:00:00Z")) <= 27 * 3600000
  );
}
export const historyLimit = 3000;
export function readHistory(value: unknown): Moment[] {
  if (!Array.isArray(value)) return [];
  return value
    .slice(-historyLimit)
    .filter(
      (m) =>
        m &&
        typeof m.key === "string" &&
        typeof m.id === "string" &&
        ["films", "series", "episodes", "chapters", "games", "started"].includes(m.kind) &&
        Number.isFinite(m.amount) &&
        typeof m.day === "string" &&
        validCalendarDate(m.day) &&
        Number.isFinite(m.at),
    );
}

// Derive changes from the accepted document delta, never from imported titles or client-supplied totals.
export function activityChanges(
  before: LibraryDocument,
  after: LibraryDocument,
  batch: Mutation,
  identity: (t: Title) => string,
) {
  const history = readHistory(before.history);
  if (batch.undoOf) return history.filter((m) => m.id !== batch.undoOf);
  if (!batch.at || !batch.day || after.preferences?.historyOff) return history;
  const seen = new Set<string>();
  function add(key: string, kind: MomentKind, amount: number) {
    if (!amount || seen.has(key + "." + kind)) return;
    seen.add(key + "." + kind);
    history.push({
      id: batch.id,
      at: batch.at!,
      day: batch.day!,
      key,
      kind,
      amount: Math.round(amount * 10) / 10,
    });
  }
  for (const op of batch.operations) {
    if (op.type === "manga-progress") {
      const key = "manga:" + op.manga.id,
        old = before.manga?.[op.manga.id]?.progress,
        next = after.manga?.[op.manga.id]?.progress;
      if (!next) continue;
      if (old?.status !== "reading" && next.status === "reading") add(key, "started", 1);
      add(key, "chapters", next.chapters - (old?.chapters || 0));
    } else if (op.type === "game-status") {
      const old = before.games?.[op.id],
        next = after.games?.[op.id],
        key = "game:" + op.id;
      if (next === "playing" && old !== next) add(key, "started", 1);
      if (next && old !== next) add(key, "games", next === "finished" ? 1 : old === "finished" ? -1 : 0);
    } else if (
      op.type === "episode" ||
      op.type === "tracking" ||
      (op.type === "title" && !op.import && "watched" in op.fields)
    ) {
      const key = "screen:" + identity(op.title),
        find = (doc: LibraryDocument) => Object.values(doc.entries).find((e) => sameTitle(e.title, op.title));
      const old = find(before),
        next = find(after);
      if (op.type === "title") {
        const kind = op.title.kind === "movie" ? "films" : "series";
        add(key, kind, Number(!!next?.watched) - Number(!!old?.watched));
      }
      if (next?.progress?.tracking && !old?.progress?.tracking) add(key, "started", 1);
      if (op.type === "episode") {
        const count = (entry: typeof old) =>
          Object.values(entry?.progress?.episodes || {}).reduce(
            (n, s) => n + Object.values(s).filter(Boolean).length,
            0,
          );
        add(key, "episodes", count(next) - count(old));
      }
    }
  }
  return history.slice(-historyLimit);
}
export function netActivity(history: Moment[]) {
  // Correct totals against the last logged increments, including across month boundaries.
  const result: Moment[] = [],
    byKey = new Map<string, Moment[]>();
  for (const event of history) {
    const key = event.key + "." + event.kind,
      stack = byKey.get(key) || [];
    if (event.amount > 0) {
      const copy = { ...event };
      result.push(copy);
      stack.push(copy);
      byKey.set(key, stack);
    } else {
      let remove = -event.amount;
      while (stack.length && remove > 0) {
        const head = stack[stack.length - 1],
          delta = Math.min(head.amount, remove);
        head.amount = Math.round((head.amount - delta) * 10) / 10;
        remove = Math.round((remove - delta) * 10) / 10;
        if (!head.amount) stack.pop();
      }
    }
  }
  return result.filter((m) => m.amount > 0);
}
// Use corrected events in the requested period. A whole title counts once,
// while chapters and episodes contribute the amount actually logged.
export function activityCounts(events: Moment[]) {
  const counts = { films: 0, series: 0, episodes: 0, games: 0, chapters: 0 };
  const seen = new Set<string>();
  for (const {kind, key, amount} of events) {
    if (kind === "started") continue;
    if (kind === "chapters" || kind === "episodes") {
      counts[kind] = Math.round((counts[kind] + amount) * 10) / 10;
    } else {
      const id = kind + ":" + key;
      if (!seen.has(id)) counts[kind]++;
      seen.add(id);
    }
  }
  return counts;
}

export function historyCoverage(history: Moment[], period: string, paused: boolean) {
  const first = history.reduce((min, m) => !min || m.day < min ? m.day : min, "");
  const boundary = first.slice(0, period.length);
  const limited = history.length >= historyLimit && period <= boundary;
  const partial = limited || (!!first && first > period + (period.length === 4 ? "-01-01" : "-01"));
  return { first, limited, partial, paused };
}

export function wrapped(history: Moment[], period: string) {
  const events = netActivity(history).filter((m) => m.day.startsWith(period + "-")),
    counts = activityCounts(events),
    days = new Set<string>(),
    titles = new Map<string, Set<string>>();
  for (const m of events) {
    days.add(m.day);
    const dates = titles.get(m.key) || new Set<string>();
    dates.add(m.day);
    titles.set(m.key, dates);
  }
  return {
    counts,
    days: days.size,
    activeDates: days,
    unique: titles.size,
    top: [...titles].sort((a, b) => b[1].size - a[1].size).slice(0, 3),
  };
}
