import { eveningPicks, screenCandidates, fittingPicks, type Change } from "./evening-plans";
import { timeLimits } from "./tonight";
import type { ShelfFormat } from "./home-preferences";
import { localDay, type ShelfItem } from "./scene-shelf";

type Context = Parameters<typeof screenCandidates>[1] & {
  gamingEnabled: boolean;
  home: { formats: ShelfFormat[] };
};
type Summaries = Parameters<typeof eveningPicks>[1];
export type TonightChoice = {
  item: ShelfItem;
  key: string;
  label: string;
  minutes: number;
  service?: string;
};
export const timeChoices = timeLimits.filter(n => n > 0 && n <= 90 && n !== 30);
export function validMinutes(n: number) {
  return Number.isInteger(n) && n > 0 && n <= 360;
}

export function allowedFormats(library: Context) {
  return library.home.formats.filter(f => f !== "game" || library.gamingEnabled);
}

export function tonightOptions(items: ShelfItem[], library: Context, summaries: Summaries, now: Date) {
  const today = localDay(now);
  const formats = allowedFormats(library);
  const pool = items.filter(item => formats.includes(item.format) && !library.plans[item.key]);
  const screens = eveningPicks(screenCandidates(pool, library, now), summaries, today);
  const sessions = pool.filter(item =>
    (item.format === "game" && item.status === "playing" && item.game.released &&
      (!item.game.date || item.game.date <= today)) ||
    (item.format === "manga" && item.progress.status === "reading" &&
      (!item.manga.startDate || item.manga.startDate <= today)));
  return { screens, sessions };
}

export type TonightFilter = "All" | "Watch" | "Play" | "Read";
export function libraryShortlist(
  { screens, sessions }: ReturnType<typeof tonightOptions>, minutes: number, filter: TonightFilter,
): TonightChoice[] {
  if (!validMinutes(minutes)) return [];
  const fits = filter === "All" || filter === "Watch"
    ? fittingPicks(screens, minutes)
      .sort((a, b) => Number(!!b.item.filmMinutes) - Number(!!a.item.filmMinutes) ||
        Number(b.item.group === "In progress") - Number(a.item.group === "In progress"))
    : [];
  const timed = sessions.flatMap(item => {
    const mode = item.format === "game" ? "Play" : "Read";
    return filter === "All" || filter === mode
      ? [{ item, key: item.key, label: mode === "Play" ? "Playing" : "Reading", minutes: Math.min(30, minutes) }]
      : [];
  });
  const all: TonightChoice[] = [...fits, ...timed];
  // Give each format a turn before filling spare places with more of the same.
  const taken = new Set<ShelfFormat>();
  const first = all.filter(({ item }) => {
    if (taken.has(item.format)) return false;
    taken.add(item.format);
    return true;
  });
  return [...first, ...all.filter(p => !first.includes(p))].slice(0, 3);
}

export function tonightChange(choice: TonightChoice, date: string, minutes: number, budget: number): Change | null {
  if (!validMinutes(budget) || !validMinutes(minutes) || minutes > budget ||
      ("title" in choice.item && minutes !== choice.minutes)) return null;
  return { key: choice.key, date, previous: null, ...(choice.item.format !== "movie" && { minutes }) };
}
