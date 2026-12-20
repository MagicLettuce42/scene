import { validCalendarDate, addDays } from "./episode-calendar";
import type { ShelfItem } from "./scene-shelf";
import type { ServiceAnnouncement } from "./service-announcements";
import { sameTitle, services, type Title } from "./catalogue";
import type { SceneUpdate } from "./updates";
export type DateEntry = {
  key: string;
  date: string;
  label: string;
  episode?: { season: number; number: number };
  chapter?: number;
};
export function catalogueDates(items: ShelfItem[], selected: string[]): DateEntry[] {
  const dates: DateEntry[] = [];
  for (const item of items) {
    if ("title" in item) {
      const r = item.title.upcomingRelease;
      if (r && validCalendarDate(r.date)) {
        if (r.kind === "streaming" && !selected.includes(r.service)) continue;
        dates.push({
          key: item.key,
          date: r.date,
          label:
            r.kind === "streaming"
              ? r.label + " · " + (services.find((s) => s.key === r.service)?.name || r.service)
              : r.kind === "series"
                ? "Series premiere"
                : r.kind === "cinema"
                  ? "Cinema release"
                  : "Digital release",
        });
      }
    } else if (item.format === "game" && item.game.date && validCalendarDate(item.game.date)) {
      dates.push({ key: item.key, date: item.game.date, label: "Game release" });
    } else if (item.format === "manga" && item.manga.startDate && validCalendarDate(item.manga.startDate)) {
      dates.push({ key: item.key, date: item.manga.startDate, label: "Manga premiere" });
    }
  }
  return dates;
}
export function leavingMatches(
  entries: ServiceAnnouncement[],
  saved: Title[],
  selected: string[],
  today: string,
): SceneUpdate[] {
  return entries.flatMap((e) => {
    if (
      !selected.includes(e.service) ||
      !validCalendarDate(e.date) ||
      e.date < today ||
      e.date > addDays(today, 29)
    )
      return [];
    const title = saved.find(
      (t) =>
        t.kind === e.kind &&
        (e.tmdbId && t.tmdbId
          ? e.tmdbId === t.tmdbId
          : !!(t.year && e.year) &&
            sameTitle(t, {
              ...t,
              id: "departure-" + e.id,
              tmdbId: undefined,
              imdbId: undefined,
              name: e.name,
              year: e.year,
            })),
    );
    if (!title) return [];
    const name = services.find((s) => s.key === e.service)?.name || e.service;
    return [
      {
        id: "leaving:" + e.id + ":" + e.date,
        kind: "leaving" as const,
        date: e.date,
        title,
        name: title.name,
        digestLabel: "Last day on " + name,
        description:
          "Last day on " +
          name +
          " · " +
          new Date(e.date + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
        fresh: true,
      },
    ];
  });
}
