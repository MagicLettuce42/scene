"use client";
import { useEffect, useState } from "react";
import { CalendarDays, Check } from "lucide-react";
import { cachedJSON } from "../../lib/client-cache";
import { type EpisodeCatalogue, episodeWatched, firstIncompleteSeason } from "../../lib/episodes";
import { episodeKey, episodeSchedule, type PlanDate } from "../../lib/episode-plans";
import { addDays } from "../../lib/episode-calendar";
import type { ShelfItem } from "../../lib/scene-shelf";

type Props = {
  item: Extract<ShelfItem, { title: unknown }>;
  today: string;
  date: string;
  plans: Record<string, string>;
  save: (dates: PlanDate[]) => boolean;
};
const shortDate = (date: string) =>
  new Date(date + "T12:00:00").toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

function useCatalogue(url: string, retry: number) {
  const [loaded, setLoaded] = useState<{ url: string; retry: number; data?: EpisodeCatalogue }>();
  useEffect(() => {
    if (!url) return;
    const ac = new AbortController();
    cachedJSON<EpisodeCatalogue>(url, AbortSignal.any([ac.signal, AbortSignal.timeout(15000)]), retry > 0)
      .then((data) => {
        if (!ac.signal.aborted) setLoaded({ url, retry, data });
      })
      .catch(() => {
        if (!ac.signal.aborted) setLoaded({ url, retry });
      });
    return () => ac.abort();
  }, [url, retry]);
  return loaded?.url === url && loaded.retry === retry ? loaded : undefined;
}

export default function EpisodePlanner({ item, today, date, plans, save }: Props) {
  const [retry, setRetry] = useState(0);
  const [seasonChoice, setSeasonChoice] = useState<number>();
  const [start, setStart] = useState(date < today ? today : date);
  const [pace, setPace] = useState(1);
  const [deadline, setDeadline] = useState<string>();
  const [omit, setOmit] = useState<number[]>([]);
  const [error, setError] = useState(false);
  const url = "/api/title/tmdb-tv-" + item.title.tmdbId + "/episodes";
  const series = useCatalogue(url, retry);
  const seasons = series?.data?.seasons.filter((s) => s.number > 0) || [];
  const season = seasonChoice ?? firstIncompleteSeason(seasons, item.progress)?.number ?? seasons[0]?.number;
  const catalogue = useCatalogue(season ? url + "?season=" + season : "", retry);
  const retryUI = (
    <div role="alert">
      Episode details couldn’t load.{" "}
      <button className="text-button" onClick={() => setRetry((n) => n + 1)}>
        Try again
      </button>
    </div>
  );
  if (!series) return <p role="status">Finding seasons…</p>;
  if (!series.data) return retryUI;
  if (!season) return <p>There are no regular seasons listed yet.</p>;
  const next = seasons.find((s) => s.number === season + 1)?.airDate;
  const finish = deadline ?? (next && next > start ? addDays(next, -1) : addDays(start || today, 6));
  const available =
    catalogue?.data?.episodes?.filter(
      (e) =>
        e.airDate &&
        e.airDate <= today &&
        !episodeWatched(item.progress, season, e.number) &&
        !plans[episodeKey(item.key, season, e.number)],
    ) || [];
  const selected = available
    .map((e) => e.number)
    .filter((n) => !omit.includes(n))
    .sort((a, b) => a - b);
  const schedule =
    start >= today
      ? episodeSchedule(item.key, season, selected, start, pace || 1, pace ? undefined : finish)
      : [];
  const nights = new Map<string, number[]>();
  schedule.forEach((p, i) => nights.set(p.date, [...(nights.get(p.date) || []), selected[i]]));
  const tooMany = Object.keys(plans).length + selected.length > 500;
  return (
    <section className="episode-plan">
      <h3>{item.name}</h3>
      <div className="plan-fields">
        <label>
          Season
          <select
            value={season}
            onChange={(e) => {
              setSeasonChoice(+e.target.value);
              setOmit([]);
              setDeadline(undefined);
            }}
          >
            {seasons.map((s) => (
              <option key={s.number} value={s.number}>
                Season {s.number}
              </option>
            ))}
          </select>
        </label>
        <label>
          Start date
          <input
            type="date"
            min={today}
            max="2100-12-31"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
      </div>
      {!catalogue ? (
        <p role="status">Checking episodes…</p>
      ) : !catalogue.data ? (
        retryUI
      ) : !available.length ? (
        <p>No aired episodes left to plan in this season.</p>
      ) : (
        <>
          <label>
            Viewing pace
            <select value={pace} onChange={(e) => setPace(+e.target.value)}>
              {[1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>
                  {n} episode{n === 1 ? "" : "s"} per night
                </option>
              ))}
              <option value={0}>Finish by a date</option>
            </select>
          </label>
          {!pace && (
            <label>
              Finish by
              <input
                type="date"
                min={start || today}
                max="2100-12-31"
                value={finish}
                onChange={(e) => setDeadline(e.target.value)}
              />
            </label>
          )}
          {next && next > start && (
            <button
              className="text-button"
              onClick={() => {
                setPace(0);
                setDeadline(addDays(next, -1));
              }}
            >
              Catch up before season {season + 1} · {shortDate(next)}
            </button>
          )}
          <div className="scene-heading">
            <strong>Episodes · {selected.length} selected</strong>
            <button onClick={() => setOmit(selected.length ? available.map((e) => e.number) : [])}>
              {selected.length ? "Clear" : "Select all"}
            </button>
          </div>
          <div className="episode-choices">
            {available.map((e) => {
              const picked = !omit.includes(e.number);
              return (
                <button
                  key={e.number}
                  aria-pressed={picked}
                  aria-label={"Episode " + e.number}
                  onClick={() => setOmit(picked ? [...omit, e.number] : omit.filter((n) => n !== e.number))}
                >
                  {picked && <Check size={14} />}E{e.number}
                </button>
              );
            })}
          </div>
          <p>Only aired episodes with a confirmed date are shown. Watched and planned episodes are skipped.</p>
          {selected.length > 100 ? (
            <p role="alert">Choose up to 100 episodes at a time.</p>
          ) : tooMany ? (
            <p role="alert">Remove old plans to stay within 500 calendar entries.</p>
          ) : schedule.length ? (
            <div className="plan-preview">
              <strong>
                <CalendarDays size={17} />
                {nights.size} {nights.size === 1 ? "evening" : "evenings"}
              </strong>
              {[...nights].map(([day, numbers]) => (
                <div key={day}>
                  <span>{shortDate(day)}</span>
                  <b>{numbers.map((n) => "E" + n).join(" · ")}</b>
                </div>
              ))}
            </div>
          ) : selected.length ? (
            <p role="alert">Choose a valid start and finish date.</p>
          ) : null}
          {error && <p role="alert">The plan couldn’t be saved. Check your library and try again.</p>}
          <button
            className="scene-primary"
            disabled={!schedule.length || tooMany}
            onClick={() => setError(!save(schedule))}
          >
            Add to calendar
          </button>
        </>
      )}
    </section>
  );
}
