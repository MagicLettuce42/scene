import { netActivity, type Moment } from "./activity-history";
import { sameTitle, type Title } from "./catalogue";
import { addDays, validCalendarDate } from "./episode-calendar";
import { episodeWatched } from "./episodes";
import type { ShelfItem } from "./scene-shelf";
import type { DateEntry } from "./smart-calendar";
import type { SceneUpdate } from "./updates";

type Input = {
  today: string;
  history: Moment[];
  historyOff: boolean;
  items: ShelfItem[];
  dates: DateEntry[];
  updates: SceneUpdate[];
  hidden: Title[];
};

export type DigestEntry = {
  id: string;
  name: string;
  date: string;
  details: string[];
  item?: ShelfItem;
  title?: Title;
};

export function digestActivity(history: Moment[], today: string) {
  const start = addDays(today, -6);
  const counts = { films: 0, series: 0, episodes: 0, games: 0, chapters: 0 };
  const seen = new Set<string>();
  for (const event of netActivity(history)) {
    const { kind, day, amount, key } = event;
    if (day < start || day > today || kind === "started") continue;
    if (kind === "films" || kind === "series" || kind === "games") {
      const id = kind + ":" + key;
      if (!seen.has(id)) counts[kind]++;
      seen.add(id);
    } else counts[kind] = Math.round((counts[kind] + amount) * 10) / 10;
  }
  return counts;
}

const normalise = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();

// Group notices by the underlying title and date, keeping distinct services and episode numbers.
export function weeklyDigest({ today, history, historyOff, items, dates, updates, hidden }: Input) {
  const from = addDays(today, -6), to = addDays(today, 6);
  const counts = digestActivity(historyOff ? [] : history, today);
  const byKey = new Map(items.map(item => [item.key, item]));
  const entries = new Map<string, DigestEntry>();
  const excluded = (title: Title) => hidden.some(other => sameTitle(other, title));
  function add(id: string, name: string, date: string, detail: string, item?: ShelfItem, title?: Title) {
    const key = JSON.stringify([id, date]);
    const row = entries.get(key);
    if (!row) entries.set(key, { id: key, name, date, details: [detail], item, title });
    else if (!row.details.includes(detail)) row.details.push(detail);
  }
  for (const { key, date, label, episode, chapter } of dates) {
    if (!validCalendarDate(date) || date < today || date > to) continue;
    const item = byKey.get(key);
    if (!item || item.group === "Finished") continue;
    if ("title" in item && excluded(item.title)) continue;
    if (episode && (item.format !== "series" || episodeWatched(item.progress, episode.season, episode.number))) continue;
    if (chapter != null && (item.format !== "manga" || item.progress.chapters >= chapter)) continue;
    add(key, item.name, date, label, item, "title" in item ? item.title : undefined);
  }
  const notices = new Set<string>();
  // Reminders only carry a name. Match them after dated titles, and only with an unambiguous match.
  const ordered = [...updates].sort((a,b) => Number(!a.title) - Number(!b.title) || a.id.localeCompare(b.id));
  for (const update of ordered) {
    const { id, title, kind, name } = update;
    const date = update.date.slice(0, 10);
    if (!validCalendarDate(date) || date < from || date > to || notices.has(id)) continue;
    if ((kind === "leaving" && date < today) || (kind === "availability" && date > today)) continue;
    if (title && excluded(title)) continue;
    notices.add(id);
    const label = update.digestLabel || update.description;
    if (title) {
      const item = items.find(i => "title" in i && sameTitle(i.title, title));
      const key = item?.key || [title.kind, title.tmdbId || title.imdbId || title.id].join(":");
      add(key, name, date, label, item, title);
    } else {
      const matches = [...entries.values()].filter(r => r.title && r.date === date && normalise(r.name) === normalise(name));
      if (matches.length === 1) {
        const row = matches[0];
        if (!row.details.includes(label)) row.details.push(label);
      } else add("reminder:" + normalise(name), name, date, label);
    }
  }
  const rows = [...entries.values()];
  const upcoming = rows.filter(r => r.date >= today).sort((a,b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
  const recent = rows.filter(r => r.date < today).sort((a,b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name));
  const hasActivity = Object.values(counts).some(n => n > 0);
  return { from, to, today, counts, hasActivity, historyOff, upcoming, recent, empty: !rows.length && !hasActivity };
}
export type Digest = ReturnType<typeof weeklyDigest>;
