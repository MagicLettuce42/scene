"use client";
import { useEffect, useState, useRef } from "react";
import { cachedJSON } from "../../lib/client-cache";
import {
  type EpisodeCatalogue,
  allEpisodesWatched,
  firstIncompleteSeason,
  nextEpisode,
  episodeReleased,
  episodeWatched,
} from "../../lib/episodes";
import type { ShelfItem } from "../../lib/scene-shelf";

// A missing season or unavailable feed is never evidence that a series is finished.
export type SeriesSummary = {
  waiting: boolean;
  complete: boolean;
  episode?: { season: number; number: number; watched: number; total: number; runtime: number | null; airDate: string | null };
};

export function useSeriesSummaries(items: ShelfItem[], today: string, delay = 0, limit = 20) {
  return useSeriesLookup(items, today, delay, limit).summaries;
}

export function useSeriesLookup(items: ShelfItem[], today: string, delay = 0, limit = 20) {
  const active = items.filter(
    (item): item is Extract<ShelfItem, { title: unknown }> =>
      item.format === "series" && !!item.title.tmdbId && !!item.progress,
  ).slice(0, limit);
  const [found, setFound] = useState<Record<string, SeriesSummary & { signature: string }>>({});
  const [settled, setSettled] = useState("");
  const checked = useRef(new Map<string, string>());
  const [refresh, bump] = useState(0);
  useEffect(() => {
    let last = Date.now();
    const renew = () => {
      if (document.visibilityState === "visible" && Date.now() - last > 15 * 60 * 1000) {
        last = Date.now();
        bump((n) => n + 1);
      }
    };
    document.addEventListener("visibilitychange", renew);
    const timer = setInterval(renew, 900000);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", renew);
    };
  }, []);
  const signature = (item: (typeof active)[number]) =>
    JSON.stringify([today, refresh, item.title.tmdbId, item.progress?.episodes]);
  const inputs = JSON.stringify(active.map((item) => [item.key, signature(item)]));
  useEffect(() => {
    const jobs = JSON.parse(inputs) as [string, string][];
    const ac = new AbortController();
    async function worker() {
      while (jobs.length && !ac.signal.aborted) {
        const [key, signature] = jobs.shift()!;
        if (checked.current.get(key) === signature) continue;
        const [day, , id, episodes] = JSON.parse(signature),
          progress = { tracking: true, episodes };
        try {
          const url = "/api/title/tmdb-tv-" + id + "/episodes";
          const catalogue = await cachedJSON<EpisodeCatalogue>(url, ac.signal);
          const complete = allEpisodesWatched(catalogue.seasons, progress);
          const summary: SeriesSummary = { complete, waiting: complete };
          const season = firstIncompleteSeason(catalogue.seasons, progress);
          if (season) {
            const info = await cachedJSON<EpisodeCatalogue>(url + "?season=" + season.number, ac.signal);
            const next =
              info.season === season.number && nextEpisode(info.episodes || [], season.number, progress);
            if (next) {
              summary.waiting = !episodeReleased(next, day);
              // A partial feed can skip an unwatched episode. Keep manual tracking in that case.
              const regular = catalogue.seasons.filter(s => s.number > 0 && s.number <= season.number);
              const entries = info.episodes || [];
              if (regular.length === season.number && regular.every(s => s.episodeCount > 0) &&
                  entries.length === season.episodeCount && entries.every((e, i) => e.number === i + 1)) {
                summary.episode = {
                  season: season.number,
                  number: next.number,
                  airDate: next.airDate,
                  runtime: next.runtime,
                  total: season.episodeCount,
                  watched: entries.filter(e => episodeWatched(progress, season.number, e.number)).length,
                };
              }
            }
          }
          if (!ac.signal.aborted) {
            checked.current.set(key, signature);
            setFound((s) => ({ ...s, [key]: { signature, ...summary } }));
          }
        } catch {
          /* Keep the card available for manual tracking. */
        }
      }
    }
    const timer = setTimeout(() => {
      void Promise.all([worker(), worker()]).then(() => {
        if (!ac.signal.aborted) setSettled(inputs);
      });
    }, delay);
    return () => {
      clearTimeout(timer);
      ac.abort();
    };
  }, [inputs, delay]);
  const summaries = new Map<string, SeriesSummary>();
  for (const item of active) {
    const result = found[item.key];
    if (result?.signature === signature(item)) summaries.set(item.key, result);
  }
  return {summaries, loading: active.length > summaries.size && settled !== inputs};
}

export function useCaughtUp(items: ShelfItem[], today: string) {
  const summaries = useSeriesSummaries(items, today, 480);
  return new Set([...summaries].filter(([, result]) => result.waiting).map(([key]) => key));
}
