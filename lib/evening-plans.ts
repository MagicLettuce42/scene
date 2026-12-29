import { remainingFilmTime } from "./film-progress";
import { sameTitle, type Title } from "./catalogue";
import { addDays, validCalendarDate } from "./episode-calendar";
import { episodeKey, episodeLabel, type CalendarPlan } from "./episode-plans";
import { findFeedback, type Feedback } from "./preferences";
import type { Region } from "./region";
import { localDay, type ShelfItem } from "./scene-shelf";
import { serviceListing } from "./watchlist-availability";

export type ScreenItem = Extract<ShelfItem, { title: Title }>;
type Context = {
  selected: string[];
  feedback: Feedback[];
  plans: Record<string, string>;
  region: Region;
};
type EpisodeInfo = { season: number; number: number; airDate: string | null; runtime?: number | null };
type Summaries = Map<string, { episode?: EpisodeInfo }>;
export type Pick = {
  item: ScreenItem;
  key: string;
  minutes: number;
  label: string;
  service: string;
  estimated: boolean;
};
export type Change = { key: string; date: string; previous: string | null; minutes?: number };
export type Slot = { date: string; start: number; end: number };
export type Suggestion = Slot & { pick: Pick };
const minute = 60000;
export function clockLabel(time: number) {
  const date = new Date(time);
  return [date.getHours(), date.getMinutes()].map((n) => String(n).padStart(2, "0")).join(":");
}

function localTime(day: string, time: string) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return NaN;
  const stamp = Date.parse(day + "T" + time + ":00");
  // A clock change can skip an entire hour locally.
  return clockLabel(stamp) === time ? stamp : NaN;
}
export function eveningWindow(day: string, from: string, until: string, now: Date): Slot | null {
  if (!validCalendarDate(day) || day < localDay(now)) return null;
  const start = Math.max(localTime(day, from), Math.ceil(now.getTime() / minute) * minute);
  const overnight = from >= "18:00" && until <= "03:00";
  const end = localTime(overnight ? addDays(day, 1) : day, until);
  if (!(end > start) || localDay(new Date(start)) !== day) return null;
  return { date: day, start, end };
}
export const endTime = (slot: Slot, pick: Pick) => slot.start + pick.minutes * minute;
export function eveningDays(start: string, today: string, plans: Record<string, string>) {
  const busy = new Set(Object.values(plans));
  return Array.from({ length: 7 }, (_, index) => {
    const date = addDays(start, index);
    return { date, busy: busy.has(date), past: date < today };
  });
}

export function watchService(item: ScreenItem, library: Context, now: Date) {
  const { title } = item;
  const flags = findFeedback(library.feedback, title);
  if (item.group === "Finished" || flags?.hidden || flags?.watched) return;
  return serviceListing(title, library.selected, now, library.region).service;
}
export function screenCandidates(items: ShelfItem[], library: Context, now: Date) {
  const scheduled = new Set(Object.keys(library.plans).map((key) => key.replace(/:s\d+:e\d+$/, "")));
  return items.flatMap((item) => {
    if (!("title" in item) || scheduled.has(item.key)) return [];
    const service = watchService(item, library, now);
    return service ? [{ item, service }] : [];
  });
}
export function eveningPicks(
  candidates: ReturnType<typeof screenCandidates>,
  summaries: Summaries,
  today: string,
) {
  const result: Pick[] = [];
  for (const { item, service } of candidates) {
    const episode = item.format === "series" ? summaries.get(item.key)?.episode : undefined;
    if (
      item.format === "series" &&
      (!episode || !episode.airDate || !validCalendarDate(episode.airDate) || episode.airDate > today)
    )
      continue;
    const minutes = item.format === "movie" && item.filmMinutes !== undefined
      ? remainingFilmTime(item.filmMinutes, item.title.runtime)
      : episode?.runtime ?? item.title.runtime;
    if (!minutes || !Number.isSafeInteger(minutes) || minutes <= 0) continue;
    result.push({
      item,
      minutes,
      service,
      estimated: !!episode && !episode.runtime,
      key: episode ? episodeKey(item.key, episode.season, episode.number) : item.key,
      label: episode ? episodeLabel(episode) : item.filmMinutes ? "Film remaining" : "Film",
    });
  }
  return result;
}
export function tonightPicks(pool: Pick[], slot: Slot) {
  return fittingPicks(pool, (slot.end - slot.start) / minute);
}
export function fittingPicks(pool: Pick[], minutes: number) {
  return pool.filter(p => !p.estimated && p.minutes <= minutes).sort((a, b) => b.minutes - a.minutes);
}

// Use the shortest windows first, preserving longer evenings for longer films.
// Each title appears at most once. Manual choices have priority.
export function suggestWeek(slots: Slot[], pool: Pick[], choices: Record<string, string>) {
  const ordered = [...slots].sort(
    (a, b) => a.end - a.start - (b.end - b.start) || a.date.localeCompare(b.date),
  );
  const draft: Suggestion[] = [];
  function add(slot: Slot, preferred: boolean) {
    const available = pool.filter(
      (p) => endTime(slot, p) <= slot.end && !draft.some((d) => sameTitle(d.pick.item.title, p.item.title)),
    );
    const chosen = preferred ? available.find((p) => p.key === choices[slot.date]) : available[0];
    if (chosen) draft.push({ ...slot, pick: chosen });
  }
  for (const slot of ordered) if (choices[slot.date]) add(slot, true);
  for (const slot of ordered) if (!draft.some((d) => d.date === slot.date)) add(slot, false);
  return draft.sort((a, b) => a.date.localeCompare(b.date));
}

export function moveMissed(
  scheduled: CalendarPlan[],
  dates: string[],
  library: Context,
  now: Date,
  skip: string[],
) {
  const today = localDay(now);
  const busy = new Set(Object.values(library.plans));
  const free = [...new Set(dates)].filter((d) => validCalendarDate(d) && d >= today && !busy.has(d)).sort();
  const earlier = (a: CalendarPlan, b: CalendarPlan) =>
    a.episode && b.episode ? a.episode.season - b.episode.season || a.episode.number - b.episode.number : 0;
  const candidates = scheduled.filter((p) => p.date < today && p.item.group !== "Finished");
  const moves: { plan: CalendarPlan; date: string }[] = [];
  // Walk episode numbers in order, even when the old plans were out of order.
  const pending = candidates.filter(
    (p) =>
      !skip.includes(p.key) &&
      ("title" in p.item
        ? !!watchService(p.item, library, now)
        : p.item.format === "game" || p.item.progress.status !== "paused"),
  );
  for (const date of free) {
    const index = pending.findIndex((plan) => {
      if (plan.item.format === "game" && plan.item.game.date && plan.item.game.date > date) return false;
      if (plan.item.format === "manga" && plan.item.manga.startDate && plan.item.manga.startDate > date)
        return false;
      if (!plan.episode) return true;
      return !scheduled.some((other) => {
        if (other.item.key !== plan.item.key || other.key === plan.key || !other.episode) return false;
        // Don't jump over an earlier missed episode or a later fixed date.
        if (other.date < today) return earlier(other, plan) < 0 && !moves.some((m) => m.plan.key === other.key);
        return earlier(other, plan) < 0 ? other.date >= date : other.date <= date;
      });
    });
    if (index >= 0) moves.push({ date, plan: pending.splice(index, 1)[0] });
  }
  return moves;
}

export function canSchedule(plans: Record<string, string>, changes: Change[]) {
  const busy = new Set(Object.values(plans));
  return (
    Array.isArray(changes) &&
    changes.length > 0 &&
    changes.length <= 7 &&
    changes.every((c) => c && typeof c.key === "string" && typeof c.date === "string" &&
      (c.minutes === undefined || (Number.isInteger(c.minutes) && c.minutes > 0 && c.minutes <= 360))) &&
    new Set(changes.map((c) => c.key)).size === changes.length &&
    new Set(changes.map((c) => c.date)).size === changes.length &&
    Object.keys(plans).length + changes.filter((c) => !c.previous).length <= 500 &&
    changes.every(
      (c) => validCalendarDate(c.date) && !busy.has(c.date) && (plans[c.key] ?? null) === c.previous,
    )
  );
}
