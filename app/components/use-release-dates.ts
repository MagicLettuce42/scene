"use client";
import { useEffect, useState } from "react";
import { addDays, type CalendarData, validCalendarDate } from "../../lib/episode-calendar";
import type { ShelfItem } from "../../lib/scene-shelf";
import { catalogueDates, type DateEntry } from "../../lib/smart-calendar";
import { cachedJSON } from "../../lib/client-cache";
export function useReleaseDates(items: ShelfItem[], from: string, selected: string[], revision = 0) {
  const [limit, setLimit] = useState(16);
  const [results, setResults] = useState<{
    key: string;
    dates: DateEntry[];
    partial: boolean;
    busy: boolean;
  }>();
  const sources = items.flatMap((i) =>
    i.format === "series" && i.progress && i.title.tmdbId
      ? [{ key: i.key, id: i.title.tmdbId, kind: "series" }]
      : i.format === "manga" && i.progress.status === "reading"
        ? [{ key: i.key, id: Number(i.manga.id.slice(6)), kind: "manga" }]
        : [],
  );
  const key = JSON.stringify({ from, revision, sources: sources.slice(0, limit) });
  useEffect(() => {
    const ac = new AbortController(),
      dates: DateEntry[] = [];
    const queue = JSON.parse(key).sources as typeof sources;
    let partial = false;
    async function load() {
      while (queue.length && !ac.signal.aborted) {
        const job = queue.shift()!;
        try {
          if (job.kind === "series") {
            const data = await cachedJSON<CalendarData>(
              "/api/title/tmdb-tv-" + job.id + "/calendar?from=" + from,
              ac.signal,
              revision > 0,
            );
            partial ||= data.partial;
            for (const ep of data.episodes)
              if (ep.airDate && validCalendarDate(ep.airDate))
                dates.push({
                  key: job.key,
                  date: ep.airDate,
                  episode: { season: ep.season, number: ep.number },
                  label: "Season " + ep.season + " · Episode " + ep.number,
                });
          } else {
            const data = await cachedJSON<{ chapters: { date: string; number: number }[] }>(
              "/api/manga?id=" + job.id,
              ac.signal,
              revision > 0,
            );
            for (const ch of data.chapters)
              if (validCalendarDate(ch.date))
                dates.push({ key: job.key, date: ch.date, chapter: ch.number, label: "Chapter " + ch.number });
          }
        } catch {
          partial = true;
        }
        if (!ac.signal.aborted) setResults({ key, dates: dates.slice(), partial, busy: true });
      }
    }
    void Promise.all([load(), load()]).then(() => {
      if (!ac.signal.aborted) setResults({ key, dates, partial, busy: false });
    });
    return () => ac.abort();
  }, [key, from, revision]);
  const current = results?.key === key ? results : null;
  const dates = [...catalogueDates(items, selected), ...(current?.dates || [])]
    .filter((d) => d.date >= from && d.date <= addDays(from, 6))
    .sort((a, b) => a.date.localeCompare(b.date));
  return {
    dates,
    busy: sources.length > 0 && (!current || current.busy),
    partial: current?.partial,
    more: sources.length > limit ? () => setLimit((n) => n + 16) : null,
  };
}
