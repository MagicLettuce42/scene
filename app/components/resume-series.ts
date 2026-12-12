"use client";
import { useEffect, useState, useRef } from "react";
import { cachedJSON } from "../../lib/client-cache";
import {
  type EpisodeCatalogue,
  allEpisodesWatched,
  firstIncompleteSeason,
  nextEpisode,
  episodeReleased,
} from "../../lib/episodes";
import type { ShelfItem } from "../../lib/scene-shelf";

// A missing season or unavailable feed is never evidence that a series is finished.
export function useCaughtUp(items: ShelfItem[], today: string) {
  const active = items.filter(
    (item): item is Extract<ShelfItem, { title: unknown }> =>
      item.format === "series" && !!item.title.tmdbId && !!item.progress,
  );
  const [found, setFound] = useState<Record<string, { signature: string; waiting: boolean }>>({});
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
  const inputs = JSON.stringify(active.slice(0, 20).map((item) => [item.key, signature(item)]));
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
          let waiting = allEpisodesWatched(catalogue.seasons, progress);
          const season = firstIncompleteSeason(catalogue.seasons, progress);
          if (season) {
            const info = await cachedJSON<EpisodeCatalogue>(url + "?season=" + season.number, ac.signal);
            const next =
              info.season === season.number && nextEpisode(info.episodes || [], season.number, progress);
            waiting = !!next && !episodeReleased(next, day);
          }
          if (!ac.signal.aborted) {
            checked.current.set(key, signature);
            setFound((s) => ({ ...s, [key]: { signature, waiting } }));
          }
        } catch {
          /* Keep the card available for manual tracking. */
        }
      }
    }
    const timer = setTimeout(() => {
      void worker();
      void worker();
    }, 480);
    return () => {
      clearTimeout(timer);
      ac.abort();
    };
  }, [inputs]);
  return new Set(
    active.filter((i) => found[i.key]?.waiting && found[i.key].signature === signature(i)).map((i) => i.key),
  );
}
