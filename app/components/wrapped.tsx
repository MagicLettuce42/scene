"use client";
import { useState, type ReactNode } from "react";
import { Clapperboard, ChartNoAxesColumn, ChevronLeft, ChevronRight, Film, Tv, BookOpen, Gamepad2 } from "lucide-react";
import { historyCoverage, wrapped } from "../../lib/activity-history";
import { type ShelfItem } from "../../lib/scene-shelf";
import type { HubProps } from "./scene-items";
import WrappedGoals from "./wrapped-goals";

export default function Wrapped({
  today,
  library,
  items,
  cover,
  openGoals,
}: {
  today: string;
  library: Pick<HubProps["library"], "goals" | "copyGoals" | "history" | "historyOff" | "gamingEnabled" | "controlHistory">;
  cover: (item: ShelfItem) => ReactNode;
  openGoals: () => void;
  items: ShelfItem[];
}) {
  const currentYear = Number(today.slice(0, 4));
  const [year, setYear] = useState(() => !!library.goals[currentYear]),
    [offset, setOffset] = useState(0),
    [confirm, setConfirm] = useState(false);
  const date = new Date(today.slice(0, 7) + "-01T12:00:00Z");
  date.setUTCMonth(date.getUTCMonth() + offset * (year ? 12 : 1));
  const period = date.toISOString().slice(0, year ? 4 : 7),
    result = wrapped(library.history, period);
  const top = result.top.flatMap(([key, days]) => {
    const item = items.find((i) => i.key === key);
    return item ? [{ item, days: days.size }] : [];
  });
  const coverage = historyCoverage(library.history, period, library.historyOff);
  const first = year ? [coverage.first.slice(0, 4), ...Object.keys(library.goals)].filter(Boolean).sort()[0]
    : coverage.first.slice(0, 7);
  const earliest = coverage.first && new Date(coverage.first + "T12:00:00Z").toLocaleDateString("en-GB",
    { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const summary = [
    { icon: Film, value: result.counts.films, label: "Films watched" },
    { icon: Clapperboard, value: result.counts.series, label: "Series finished" },
    { icon: Tv, value: result.counts.episodes, label: "Episodes watched" },
    { icon: BookOpen, value: result.counts.chapters, label: "Chapters read" },
    ...(library.gamingEnabled || result.counts.games
      ? [{ icon: Gamepad2, value: result.counts.games, label: "Games finished" }]
      : []),
  ];
  return (
    <section className="recap">
      <div className="scene-segments">
        {["Month", "Year"].map((unit, i) => (
          <button
            key={unit}
            aria-pressed={year === !!i}
            onClick={() => {
              setYear(!!i);
              setOffset(0);
            }}
          >
            {unit}
          </button>
        ))}
      </div>
      <div className="scene-heading">
        <button
          aria-label="Previous period"
          disabled={!first || period <= first}
          onClick={() => setOffset(offset - 1)}
        >
          <ChevronLeft />
        </button>
        <h2>
          {year
            ? period
            : date.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })}
        </h2>
        <button aria-label="Next period" disabled={!offset} onClick={() => setOffset(offset + 1)}>
          <ChevronRight />
        </button>
      </div>
      <div className="recap-hero">
        <ChartNoAxesColumn />
        <strong>
          {result.days} active {result.days === 1 ? "day" : "days"}
        </strong>
        <span>
          {result.unique
            ? result.unique + " different " + (result.unique === 1 ? "title" : "titles")
            : "Your next update starts the story"}
        </span>
      </div>
      {(coverage.paused || coverage.partial || !earliest) && <div className="wr-coverage" role="status">
        {coverage.paused && <p>Activity history is paused. New progress won’t count until you resume.</p>}
        {!earliest ? <p>No activity recorded. Your targets are separate from your history.</p>
          : coverage.partial && <p>{coverage.limited ? "Only the latest 3,000 changes are kept." : "Totals may be incomplete."} The earliest saved change is from {earliest}.</p>}
      </div>}
      {year && <WrappedGoals key={period} year={Number(period)} {...{currentYear, library, openGoals}}/>}
      <div className="recap-grid">
        {summary.map(({ icon: Icon, value, label }) => (
          <div key={label}>
            <Icon size={20} />
            <strong>{value.toLocaleString("en-GB")}</strong>
            {label}
          </div>
        ))}
      </div>
      {top.length > 0 && (
        <>
          <h3>Most active titles</h3>
          {top.map(({ item, days }) => (
            <div key={item.key} className="scene-row">
              <span className="scene-thumbnail">
                {cover(item)}
              </span>
              <span>
                <strong>{item.name}</strong>
                <small>
                  {days} active {days === 1 ? "day" : "days"}
                </small>
              </span>
            </div>
          ))}
        </>
      )}
      <p>
        A series counts once when you mark it finished. Episodes count separately.
        Imported watches don’t count towards Wrapped or goals.
      </p>
      <details>
        <summary>Private activity history</summary>
        <p>
          Scene keeps your last 3,000 activity changes, including bulk edits and corrections.
          {earliest && " The earliest saved change is from " + earliest + "."}
          {" "}Older changes and activity during a pause are excluded. Pausing also pauses goal progress and recent activity sorting.
        </p>
        <button
          className="scene-row-link"
          onClick={() => library.controlHistory(library.historyOff ? "resume" : "pause")}
        >
          {library.historyOff ? "Resume activity history" : "Pause activity history"}
        </button>
        {confirm ? (
          <>
            <p>Clear activity for all months and years? This resets goal counts too. Your targets and library will stay.</p>
            <button
              className="scene-row-link"
              onClick={() => {
                library.controlHistory("clear");
                setConfirm(false);
              }}
            >
              Yes, clear history
            </button>
            <button className="scene-row-link" onClick={() => setConfirm(false)}>
              Cancel
            </button>
          </>
        ) : (
          <button
            disabled={!library.history.length}
            className="scene-row-link"
            onClick={() => setConfirm(true)}
          >
            Clear activity history
          </button>
        )}
      </details>
    </section>
  );
}
