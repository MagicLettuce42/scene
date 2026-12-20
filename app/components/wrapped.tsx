"use client";
import { useState } from "react";
import { ChartNoAxesColumn, ChevronLeft, ChevronRight, Film, Tv, BookOpen, Gamepad2 } from "lucide-react";
import { wrapped } from "../../lib/activity-history";
import { type ShelfItem } from "../../lib/scene-shelf";
import { type HubProps, Cover } from "./scene-items";

export default function Wrapped({
  today,
  library,
  items,
}: {
  today: string;
  library: HubProps["library"];
  items: ShelfItem[];
}) {
  const [year, setYear] = useState(false),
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
  const first = library.history.map((e) => e.day).sort()[0];
  const summary = [
    { icon: Film, value: result.counts.films, label: "Films watched" },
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
          disabled={!first || period <= first.slice(0, period.length)}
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
      <div className="recap-grid">
        {summary.map(({ icon: Icon, value, label }) => (
          <div key={label}>
            <Icon size={20} />
            <strong>{value}</strong>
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
                <Cover item={item} />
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
        Counts progress logged in Scene from this update onwards, including bulk edits. Earlier totals remain
        in your library.
      </p>
      <details>
        <summary>Private activity history</summary>
        <p>
          Your last 3,000 changes sync with your account. Pausing also pauses goal progress and recent activity sorting.
          Existing progress stays intact.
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
