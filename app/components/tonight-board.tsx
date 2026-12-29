"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { BookOpen, CalendarCheck, Check, ChevronRight, Film, Gamepad2, Moon, Tv } from "lucide-react";
import { filmTime } from "../../lib/film-progress";
import type { ShelfFormat } from "../../lib/home-preferences";
import type { ShelfItem } from "../../lib/scene-shelf";
import {
  libraryShortlist, timeChoices, validMinutes, type TonightChoice, type TonightFilter, type tonightOptions,
} from "../../lib/tonight-library";

const labels = { movie: "Film", series: "Episode", game: "Game", manga: "Manga" };
const icons = { movie: Film, series: Tv, game: Gamepad2, manga: BookOpen };
type Props = {
  options: ReturnType<typeof tonightOptions>;
  formats: ShelfFormat[];
  loading: boolean;
  booked: boolean;
  date: string;
  cover: (item: ShelfItem) => ReactNode;
  confirm: (pick: TonightChoice, duration: number, limit: number) => boolean;
};

export function TonightBoard({ options, formats, loading, booked, date, cover, confirm }: Props) {
  const [budget, setBudget] = useState("35");
  const [custom, setCustom] = useState(false);
  const [mode, setMode] = useState<TonightFilter>("All");
  const [selection, select] = useState("");
  const [length, setLength] = useState("");
  const review = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (selection && review.current) {
      review.current.scrollIntoView({ block: "nearest", behavior: "instant" });
    }
  }, [selection]);
  const [error, setError] = useState(false);
  const minutes = Number(budget);
  const filters: TonightFilter[] = ["All"];
  if (formats.some(f => f === "movie" || f === "series")) filters.push("Watch");
  if (formats.includes("game")) filters.push("Play");
  if (formats.includes("manga")) filters.push("Read");
  const filter = filters.includes(mode) ? mode : "All";
  const choices = libraryShortlist(options, minutes, filter);
  const identity = (p: TonightChoice) => JSON.stringify([date, p.key, p.minutes, p.service, filter, budget]);
  const selected = choices.find(p => identity(p) === selection);
  const session = selected && !("title" in selected.item);
  const duration = session ? Number(length) : selected?.minutes ?? 0;
  const valid = validMinutes(duration) && duration <= minutes;
  const day = new Date(date + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  function reset() { select(""); setError(false); }
  const empty = filter === "Play" ? "Add a released game to Playing to plan a session."
    : filter === "Read" ? "Move a manga to Reading to plan a session."
    : "Nothing fits yet. Try more time or check streaming availability in your library.";
  return <section className="tn-board" aria-label="Tonight from your library">
    <div className="tn-head"><span><Moon size={16} fill="currentColor"/> Tonight</span><time dateTime={date}>{day}</time></div>
    <h2>How much time do you have?</h2>
    <div className="tn-time" role="group" aria-label="Time available">
      {timeChoices.map(n => <button key={n} aria-pressed={!custom && n === minutes} onClick={() => {
        reset(); setCustom(false); setBudget(String(n));
      }}>{n} min</button>)}
      <button aria-pressed={custom} onClick={() => { reset(); setCustom(!custom); if (custom) setBudget("35"); }}>Custom</button>
    </div>
    {custom && <label className="tn-field">Available minutes
      <input type="number" inputMode="numeric" min="1" max="360" value={budget} onChange={e => {
        reset(); setBudget(e.target.value);
      }}/>
    </label>}
    <div className="tn-options">
      <h3>From your library</h3>
      {filters.length > 2 && <div className="tn-modes" role="group" aria-label="Activity">
        {filters.map(label => <button key={label} aria-pressed={filter === label}
          onClick={() => { reset(); setMode(label); }}>{label}</button>)}
      </div>}
    </div>
    {booked && <p className="tn-booked" role="status"><CalendarCheck size={18}/>Tonight is booked. You can change your plan in Calendar.</p>}
    <div className="tn-list">
      {choices.map(p => {
        const { item } = p;
        const Icon = icons[item.format];
        const active = selected === p;
        const timed = !("title" in item);
        const explanation = timed ? p.label : [item.format === "series" && p.label, p.service].filter(Boolean).join(" · ");
        return <button key={p.key} className="tn-card" disabled={booked} aria-pressed={active} onClick={() => {
          reset();
          if (!active) { select(identity(p)); setLength(String(p.minutes)); }
        }}>
          <span className="tn-art" aria-hidden="true">{cover(item)}</span>
          <span className="tn-meta">
            <small><Icon size={14}/>{labels[item.format]}</small>
            <strong>{item.name}</strong>
            <span>{explanation}</span>
            <b>{filmTime(timed && active && valid ? duration : p.minutes)}{timed ? " session" : item.format === "movie" && item.filmMinutes ? " left" : ""}</b>
          </span>
          {active ? <Check className="tn-check" size={18}/> : <ChevronRight className="tn-check" size={18}/>}
        </button>;
      })}
    </div>
    {!validMinutes(minutes) ? <p role="alert">Enter 1 to 360 whole minutes.</p>
      : loading && (filter === "Watch" || filter === "All") ? <p role="status">Checking released episodes…</p>
      : !choices.length ? <p role="status">{empty}</p> : null}
    {selected && !booked ? <div ref={review} className="tn-review">
      <div>
        <strong>{selected.item.name}</strong>
        {session && <label className="tn-field">Session minutes
          <input type="number" inputMode="numeric" min="1" max={minutes} value={length} onChange={e => setLength(e.target.value)}/>
        </label>}
        <p aria-live="polite">{valid ? "Tonight · " + filmTime(duration) + (minutes === duration ? " · Exact fit" : " · " + filmTime(minutes - duration) + " spare")
          : "Enter 1 to " + minutes + " whole minutes."}</p>
        {session && <p>Scheduling won’t change your progress.</p>}
      </div>
      <div className="tn-actions">
        <button onClick={reset}>Cancel</button>
        <button className="tn-confirm" disabled={!valid} onClick={() => {
          if (confirm(selected, duration, minutes)) reset();
          else setError(true);
        }}><CalendarCheck size={17}/>Confirm plan</button>
      </div>
      {error && <p role="alert">This choice is no longer available. Check your calendar and try again.</p>}
    </div> : !booked && choices.length > 0 && <p>Choose one to review it before adding it to Calendar.</p>}
  </section>;
}
