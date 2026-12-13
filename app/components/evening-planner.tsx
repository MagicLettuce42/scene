"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, CalendarCheck, ChevronRight, Clock3, LockKeyhole, Sparkles } from "lucide-react";
import { cachedJSON } from "../../lib/client-cache";
import { sameTitle, type Title } from "../../lib/catalogue";
import { durationLabel } from "../../lib/calendar-week";
import { episodeLabel, type CalendarPlan } from "../../lib/episode-plans";
import { localDay, type ShelfItem } from "../../lib/scene-shelf";
import { titleKey } from "../../lib/library-state";
import { timeLimits } from "../../lib/tonight";
import {
  clockLabel,
  eveningDays,
  eveningPicks,
  eveningWindow,
  endTime,
  moveMissed,
  screenCandidates,
  suggestWeek,
  tonightPicks,
  type Pick as EveningPick,
  type Slot,
  type ScreenItem,
} from "../../lib/evening-plans";
import { Cover, type HubProps } from "./scene-items";
import { useSeriesLookup } from "./resume-series";

type Props = {
  library: HubProps["library"];
  items: ShelfItem[];
  scheduled: CalendarPlan[];
  start: string;
  today: string;
  open: (title: Title) => void;
  close: () => void;
  saved: (message: string) => void;
};
const tabs = ["My week", "Finish by", "Missed"] as const;
type Mode = (typeof tabs)[number];
const localDate = (iso: string) => new Date(iso + "T12:00:00");
const dayLabel = (date: string) =>
  localDate(date).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
const detail = (p: EveningPick) =>
  [p.service, p.label, (p.estimated ? "~" : "") + durationLabel(p.minutes)].join(" · ");

function useFilms(library: Props["library"], slot: Slot | null) {
  const minutes = slot ? (slot.end - slot.start) / 60000 : 0;
  const limit = timeLimits.find((m) => m >= minutes) || 0;
  const query =
    minutes && library.selected.length
      ? "/api/tonight?" +
        new URLSearchParams({
          services: [...library.selected].sort().join(","),
          kind: "movie",
          mood: "any",
          offer: "all",
          minutes: String(limit),
          page: "1",
        })
      : "";
  const key = library.region + query;
  const [result, setResult] = useState<{ key: string; films: Title[]; failed: boolean }>();
  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    cachedJSON<{ titles: Title[] }>(query, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ key, films: data.titles || [], failed: false });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ key, films: [], failed: true });
      });
    return () => controller.abort();
  }, [query, key]);
  return query && result?.key === key ? result : { films: [], failed: false, loading: !!query };
}

function FinishResults({
  library,
  items,
  open,
  slot,
  pool,
  today,
  now,
  loading,
}: Pick<Props, "library" | "items" | "open" | "today"> & {
  slot: Slot | null;
  pool: EveningPick[];
  now: Date;
  loading: boolean;
}) {
  const result = useFilms(library, slot);
  if (!slot) return <p>Choose a later finish time. After 18:00 you can plan through to 03:00 tomorrow.</p>;
  if (!library.selected.length) return <p>Choose your services in Account to find something to watch.</p>;
  const extra: ScreenItem[] = result.films
    .filter((title) => title.kind === "movie" && !items.some((i) => "title" in i && sameTitle(i.title, title)))
    .map((title) => ({
      key: "screen:" + titleKey(title),
      name: title.name,
      title,
      format: "movie",
      group: "Saved",
      subtitle: "Film",
    }));
  const picks = [
    ...tonightPicks(pool, slot),
    ...tonightPicks(eveningPicks(screenCandidates(extra, library, now), new Map(), today), slot),
  ].slice(0, 8);
  return (
    <>
      <h2>Start now</h2>
      <p>
        {durationLabel((slot.end - slot.start) / 60000)} left at {clockLabel(slot.start)}. Includes runtime
        only.
      </p>
      {picks.map((p) => (
        <button className="evening-row" key={p.key} onClick={() => open(p.item.title)}>
          <span className="scene-thumbnail">
            <Cover item={p.item} />
          </span>
          <span>
            <small>Ends at {clockLabel(endTime(slot, p))}</small>
            <strong>{p.item.name}</strong>
            <span>{detail(p)}</span>
          </span>
          <ChevronRight size={18} />
        </button>
      ))}
      {loading || ("loading" in result && result.loading) ? (
        <p role="status">Checking your services…</p>
      ) : !picks.length ? (
        <p>No confirmed runtimes fit. Try a later finish.</p>
      ) : null}
      {result.failed && <p>Only your library is available right now.</p>}
    </>
  );
}

export default function EveningPlanner({ library, items, scheduled, start, today, open, close, saved }: Props) {
  const [mode, setMode] = useState<Mode>("My week");
  const [now, setNow] = useState(() => new Date());
  const [from, setFrom] = useState("19:30"),
    [until, setUntil] = useState("22:00");
  const [deadline, setDeadline] = useState(() =>
    clockLabel(now.getTime()) < "21:00" ? "22:00" : clockLabel(now.getTime() + 120 * 60000),
  );
  const [excluded, setExcluded] = useState<string[]>([]),
    [skipped, setSkipped] = useState<string[]>([]);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const week = mode === "My week",
    finish = mode === "Finish by";
  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = setInterval(tick, 30000);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", tick);
    };
  }, []);
  const days = eveningDays(start, today, library.plans);
  const dates = days.filter((d) => !d.busy && !d.past && !excluded.includes(d.date)).map((d) => d.date);
  const candidates = screenCandidates(items, library, now);
  const series = candidates
    .filter(({ item }) => item.format === "series")
    .map(({ item }) => ({
      ...item,
      progress: item.progress ||
        library.progressEntries.find((e) => sameTitle(e.title, item.title))?.progress || {
          tracking: false,
          episodes: {},
        },
    }));
  const { summaries, loading } = useSeriesLookup(series, today, 0, 12);
  const pool = eveningPicks(candidates, summaries, today);
  const slots = dates.flatMap((date) => eveningWindow(date, from, until, now) ?? []);
  const draft = suggestWeek(slots, pool, choices);
  const moves = mode === "Missed" ? moveMissed(scheduled, dates, library, now, skipped) : [];
  const missed = scheduled.filter((p) => p.date < today && p.item.group !== "Finished").length;
  const liveSlot = eveningWindow(today, clockLabel(now.getTime()), deadline, now);
  const changes = week
    ? draft.map((d) => ({ key: d.pick.key, date: d.date, previous: null }))
    : moves.map((m) => ({ key: m.plan.key, date: m.date, previous: m.plan.date }));
  const pinned = () => Object.fromEntries(draft.map((d) => [d.date, d.pick.key]));
  // Keep already visible picks in place as episode feeds arrive. A new
  // candidate can still fill an empty slot or be chosen in Swap.
  if (week && draft.some((d) => choices[d.date] !== d.pick.key)) setChoices(pinned());
  function toggle(date: string) {
    setExcluded((old) => (old.includes(date) ? old.filter((d) => d !== date) : [...old, date]));
    setError("");
  }
  function save() {
    const current = new Date();
    if (
      week &&
      draft.some((d) => {
        const fresh = eveningWindow(d.date, from, until, current);
        return !fresh || endTime(fresh, d.pick) > fresh.end;
      })
    ) {
      setNow(current);
      setError("The time has changed. Review the updated suggestions before saving.");
      return;
    }
    if (localDay(current) !== today || !library.scheduleEvenings(changes)) {
      setError("Couldn’t save these dates. Check your calendar and try again.");
      return;
    }
    saved(changes.length + (changes.length === 1 ? " plan" : " plans") + (week ? " saved" : " moved"));
  }
  const empty = !dates.length
    ? days.every((d) => d.busy)
      ? "Every evening is booked. Try a different week."
      : "Select a free evening above."
    : !week
      ? !missed
        ? "You’re all caught up. No missed plans."
        : skipped.length
          ? "No other plans can move into these dates."
          : "No plans can move here. Check your services and episode order."
      : !slots.length
        ? "Choose a later finish time or another date."
        : !library.selected.length
          ? "Choose your services in Account to plan your week."
          : !candidates.length
            ? "No unplanned titles with current availability. Add a film or series on your services to your library."
            : loading
              ? "Checking your next episodes…"
              : "No matches yet. Try a longer evening. Episodes need a release date and runtime.";
  return (
    <section className="scene-panel evening-planner">
      <button className="evening-back" onClick={close}>
        <ArrowLeft size={17} />
        Calendar
      </button>
      <div className="evening-art">
        <span>
          {week ? <Sparkles /> : finish ? <Clock3 /> : <CalendarCheck />}
          {finish ? "Tonight" : dayLabel(start) + " – " + dayLabel(days[6].date)}
        </span>
        <h1>{week ? "Plan my week" : finish ? "Finish by " + (deadline || "…") : "Missed plans"}</h1>
      </div>
      <div className="scene-segments" role="group" aria-label="Planning tools">
        {tabs.map((tab) => (
          <button
            key={tab}
            aria-pressed={mode === tab}
            onClick={() => {
              setMode(tab);
              setError("");
            }}
          >
            {tab}
            {tab === "Missed" && missed ? " (" + missed + ")" : ""}
          </button>
        ))}
      </div>
      <div className="evening-body">
        <div className="evening-settings">
          {finish ? (
            <>
              <label>
                Finish by
                <input type="time" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
              </label>
              <p>Films and next episodes on your services, starting with your library.</p>
            </>
          ) : (
            <>
              <h2>Choose evenings</h2>
              <div className="evening-days" role="group" aria-label="Evenings">
                {days.map(({ date, busy, past }) => (
                  <button
                    key={date}
                    disabled={busy || past}
                    aria-label={dayLabel(date) + (busy ? ", booked" : "")}
                    aria-pressed={!busy && !past && !excluded.includes(date)}
                    onClick={() => toggle(date)}
                  >
                    {localDate(date).toLocaleDateString("en-GB", { weekday: "short" })}
                    {busy ? <LockKeyhole size={15} /> : <strong>{Number(date.slice(-2))}</strong>}
                  </button>
                ))}
              </div>
              <p>Booked evenings stay as they are.</p>
              {week ? (
                <div className="evening-times">
                  <label>
                    Start at
                    <input type="time" value={from} onChange={(e) => setFrom(e.target.value)} />
                  </label>
                  <label>
                    Finish by
                    <input type="time" value={until} onChange={(e) => setUntil(e.target.value)} />
                  </label>
                </div>
              ) : (
                skipped.length > 0 && (
                  <button className="evening-link" onClick={() => setSkipped([])}>
                    Restore skipped ({skipped.length})
                  </button>
                )
              )}
            </>
          )}
        </div>
        <div className="evening-review">
          {finish ? (
            <FinishResults {...{ library, items, open, pool, today, now, loading }} slot={liveSlot} />
          ) : (
            <>
              <h2>{week ? "From your library" : "New dates"}</h2>
              {!changes.length ? (
                <p role="status">{empty}</p>
              ) : (
                <>
                  <p>
                    {week
                      ? "Times are estimates. Only the dates are saved."
                      : "Plans stay on their original dates until you move them."}
                  </p>
                  {week
                    ? draft.map((d) => {
                        const alternatives = pool.filter((p) => {
                          if (p.key === d.pick.key || endTime(d, p) > d.end) return false;
                          const other = draft.find((row) => row.pick.key === p.key);
                          return !other || endTime(other, d.pick) <= other.end;
                        });
                        return (
                          <div className="evening-row" key={d.date}>
                            <span className="scene-thumbnail">
                              <Cover key={d.pick.key} item={d.pick.item} />
                            </span>
                            <span>
                              <small>
                                {d.date === today ? "Today" : dayLabel(d.date)} · {clockLabel(d.start)}–
                                {clockLabel(endTime(d, d.pick))}
                              </small>
                              <strong>{d.pick.item.name}</strong>
                              <span>{detail(d.pick)}</span>
                            </span>
                            {alternatives.length > 0 && (
                              <label className="evening-link">
                                Swap
                                <select
                                  aria-label={"Swap " + d.pick.item.name}
                                  value=""
                                  onChange={(e) => {
                                    const key = e.target.value;
                                    const other = draft.find((row) => row.pick.key === key);
                                    const next = pinned();
                                    if (other) next[other.date] = d.pick.key;
                                    next[d.date] = key;
                                    setChoices(next);
                                  }}
                                >
                                  <option value="" disabled>
                                    {d.pick.item.name}
                                  </option>
                                  {alternatives.map((p) => {
                                    const other = draft.find((row) => row.pick.key === p.key);
                                    return (
                                      <option key={p.key} value={p.key}>
                                        {p.item.name} · {durationLabel(p.minutes)}
                                        {other ? " · Swap with " + dayLabel(other.date) : ""}
                                      </option>
                                    );
                                  })}
                                </select>
                              </label>
                            )}
                          </div>
                        );
                      })
                    : moves.map(({ plan, date }) => (
                        <div className="evening-row" key={plan.key}>
                          <span className="scene-thumbnail">
                            <Cover item={plan.item} />
                          </span>
                          <span>
                            <small>
                              {dayLabel(plan.date)} → {dayLabel(date)}
                            </small>
                            <strong>{plan.item.name}</strong>
                            <span>{plan.episode ? episodeLabel(plan.episode) : plan.item.subtitle}</span>
                          </span>
                          <button
                            className="evening-link"
                            aria-label={"Skip " + plan.item.name}
                            onClick={() => setSkipped((old) => [...old, plan.key])}
                          >
                            Skip
                          </button>
                        </div>
                      ))}
                  {!week && missed > changes.length && (
                    <p>{missed - changes.length} staying on their original dates.</p>
                  )}
                  {week && draft.length < dates.length && (
                    <p>
                      {loading
                        ? "Checking your next episodes…"
                        : "Only evenings with a matching title are included."}
                    </p>
                  )}
                  <button className="scene-primary" onClick={save}>
                    <CalendarCheck size={18} />
                    {week ? "Save" : "Move"} {changes.length} {changes.length === 1 ? "plan" : "plans"}
                  </button>
                </>
              )}
              {error && <p role="alert">{error}</p>}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
