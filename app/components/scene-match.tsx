"use client";

import { useRef, useState } from "react";
import {
  ArrowRight, CalendarDays, Check, ChevronRight, CircleCheck, Crown, Film, RotateCcw,
  Shuffle, SlidersHorizontal, Trophy, Undo2, X,
} from "lucide-react";
import { sameTitle, type Title } from "../../lib/catalogue";
import { matchPair, matchPool, type winnerPlan } from "../../lib/scene-match";
import type { SharedItem } from "../../lib/shared-lists";
import { Poster } from "./catalogue-cards";

type Props = {
  items: SharedItem[];
  onFind: () => void;
  onOpen: (title: Title) => void;
  planFor: PlanFor;
  plan: (title: Title, day: string) => Promise<void>;
  waiting?: boolean;
  initiallyOpen?: boolean;
};
type PlanFor = (winner: Title) => ReturnType<typeof winnerPlan>;

function metadata(title: Title) {
  return [title.year, title.kind === "movie" ? "Film" : "Series",
    title.runtime && title.runtime > 0 ? Math.round(title.runtime) + (title.kind === "movie" ? "\u00a0min" : "\u00a0min/ep") : null,
  ].filter(Boolean).join(" · ");
}
function dateLabel(day: string) {
  return new Date(day + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

function Planner({ title, planFor, plan, waiting, saving, setSaving }: Pick<Props, "planFor" | "plan" | "waiting"> & {
  title: Title; saving: boolean; setSaving: (value: boolean) => void;
}) {
  const [date, select] = useState("");
  const [error, setError] = useState("");
  const { days, today, booked, needsSave, hidden } = planFor(title);
  const ready = days.some(d => !d.busy && d.date === date);
  async function confirm() {
    if (!ready || saving || waiting) return;
    setError("");
    setSaving(true);
    try { await plan(title, date); }
    catch (err) { setError((err as Error).message || "Couldn’t save. Check your calendar and try again."); }
    finally { setSaving(false); }
  }
  return <div className="sm-plan">
    <h5><CalendarDays size={17} /> My calendar</h5>
    {hidden ? <p>This title is hidden in your library. Open its details to change that.</p>
      : booked ? <p role="status"><CircleCheck size={17} /> On your calendar · {dateLabel(booked)}</p>
      : days.every(d => d.busy) ? <p>Your next seven evenings are booked.</p>
      : <>
        <p>{needsSave ? "Save to your Watchlist and choose a free evening." : "Choose a free evening."} This plan is private.</p>
        <div className="sm-days" role="group" aria-label="Choose an evening">
          {days.map(day => <button type="button" key={day.date} disabled={day.busy || saving}
            aria-label={dateLabel(day.date) + (day.busy ? ", booked" : "")}
            aria-pressed={ready && date === day.date}
            onClick={() => { setError(""); select(day.date); }}>
            <strong>{day.date === today ? "Today" : new Date(day.date + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short" })}</strong>
            <span>{day.busy ? "Booked" : new Date(day.date + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>
          </button>)}
        </div>
        <button className="sm-main" type="button" disabled={!ready || saving || waiting} onClick={confirm}>
          {saving ? "Saving…" : waiting ? "Syncing…" : needsSave ? "Save & plan" : "Add to calendar"}
        </button>
        {error && <p role="alert">{error}</p>}
      </>}
  </div>;
}

export default function SceneMatch({ items, onOpen, onFind, planFor, plan, waiting, initiallyOpen }: Props) {
  const pool = matchPool(items);
  const [draw, setDraw] = useState<SharedItem[] | null>(() => initiallyOpen && pool.length >= 4 ? pool.slice(0, 4) : null);
  const [picks, setPicks] = useState<SharedItem[]>([]);
  const [editing, setEditing] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const header = useRef<HTMLHeadingElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const stage = useRef<HTMLElement>(null);
  const pair = draw ? matchPair(draw, picks) : [];
  const winner = picks[2]?.title;
  const round = ["Semi-final 1", "Semi-final 2", "Final", "Winner"][picks.length];
  const changed = draw?.some(slot => !pool.some(i => i.key === slot.key && sameTitle(i.title, slot.title)));
  function focusStage() {
    requestAnimationFrame(() => {
      header.current?.focus({ preventScroll: true });
      const box = stage.current?.getBoundingClientRect();
      if (box && (box.top < 68 || box.top > window.innerHeight / 3))
        stage.current?.scrollIntoView({ block: "start" });
    });
  }
  function start(four: SharedItem[], edit = false) {
    setDraw(four); setPicks([]); setEditing(edit); setPlanning(false);
    focusStage();
  }
  function close() {
    setDraw(null); setPicks([]); setEditing(false); setPlanning(false);
    requestAnimationFrame(() => trigger.current?.focus());
  }
  function rematch() {
    if (!draw) return;
    // Rotate the bracket so opponents from the first round meet different titles.
    start([draw[0], draw[3], draw[1], draw[2]]);
  }
  if (!draw) return <div className="sm-launch">
    <span className="sm-emblem"><Trophy size={23} /></span>
    <div><strong>Scene Match</strong><p>{pool.length < 4 ?
      "Add " + (4 - pool.length) + (pool.length === 3 ? " more title" : " more titles") + " for a knockout." :
      "Four titles. Three picks. One winner. Your votes stay the same."}</p></div>
    <button type="button" ref={trigger} className="sm-main" onClick={() =>
      pool.length < 4 ? onFind() : start(pool.slice(0, 4), pool.length > 4)}>
      {pool.length < 4 ? "Find films" : "Start match"} <ArrowRight size={17} />
    </button>
  </div>;
  return <section ref={stage} className="sm-stage" aria-label="Scene Match">
    <div className="sm-top">
      <strong><Trophy size={18} /> Scene Match</strong>
      <button aria-label="Close Scene Match" type="button" disabled={saving} onClick={close}><X size={21} /></button>
    </div>
    <div className="sm-body">
      <div className="sm-heading">
        {!editing && !changed && <div className="sm-progress" aria-hidden="true">
          {[0, 1, 2].map(i => <i key={i} data-state={i < picks.length ? "done" : i === picks.length ? "active" : "next"} />)}
        </div>}
        <span>{changed ? "List updated" : editing ? draw.length + " of 4 selected" : round}</span>
        <h4 ref={header} tabIndex={-1} aria-live="polite">
          {changed ? "The shortlist changed" : editing ? "Choose your four" : winner ? winner.name :
            picks.length === 2 ? "Who wins tonight?" : "Which would you watch?"}
          {!!pair.length && !changed && !editing && <span className="sr-only"> {round}. {pair[0].title.name} or {pair[1].title.name}</span>}
        </h4>
      </div>
      {changed ? <div className="sm-changed">
        <p>A title left the list. Start again with the current shortlist.</p>
        <button type="button" className="sm-main" disabled={saving} onClick={close}>Back to voting</button>
      </div> : editing ? <>
        <div className="sm-options" role="group" aria-label="Match shortlist">
          {pool.map(item => {
            const selected = draw.some(i => i.key === item.key);
            return <button key={item.key} type="button" aria-pressed={selected} disabled={!selected && draw.length === 4}
              onClick={() => setDraw(selected ? draw.filter(i => i.key !== item.key) : [...draw, item])}>
              <span className="sm-thumb"><Poster title={item.title} decorative /></span>
              <span><strong>{item.title.name}</strong><small>{metadata(item.title)}</small></span>
              <i>{selected && <Check size={15} strokeWidth={3}/>}</i>
            </button>;
          })}
        </div>
        <p className="sm-caption">The first draw uses the top four. Deselect a title to swap it.</p>
        <button className="sm-main" type="button" disabled={draw.length !== 4} onClick={() => start(draw)}>
          Start semi-finals <ArrowRight size={17} />
        </button>
      </> : winner ? <div className="sm-result">
        <div className="sm-champion">
          <span className="sm-art"><Poster title={winner} decorative /></span>
          <span className="sm-crown"><Crown size={21} /></span>
        </div>
        <p>{metadata(winner)}</p>
        <div className="sm-actions">
          <button className="sm-main" type="button" disabled={saving} aria-expanded={planning}
            onClick={() => setPlanning(v => !v)}><CalendarDays size={18}/>{planning ? "Close planner" : "Plan an evening"}</button>
          <button type="button" disabled={saving} onClick={() => onOpen(winner)}>View details <ChevronRight size={17} /></button>
        </div>
        {planning && <Planner {...{ title: winner, plan, planFor, waiting, saving, setSaving }} />}
      </div> : <>
        <div key={round} className="sm-pair">
          {pair.map(item => <button type="button" className="sm-choice" key={item.key}
            aria-label={"Pick " + item.title.name + (item.title.year ? " (" + item.title.year + ")" : "")}
            onClick={e => {
              if (e.detail > 1) return;
              setPicks([...picks, item]); focusStage();
            }}>
            <span className="sm-art"><Poster title={item.title} decorative /></span>
            <strong>{item.title.name}</strong>
            <small>{metadata(item.title)}</small>
            <span className="sm-pick">Pick <ArrowRight size={16}/></span>
          </button>)}
          <span aria-hidden="true" className="sm-vs">VS</span>
        </div>
        <p className="sm-caption">{picks.length === 1 ?
          picks[0].title.name + " is through to the final." : "Choose together on this device. Shared votes stay the same."}</p>
      </>}
    </div>
    {!changed && !editing && <div className="sm-tools">
      {picks.length > 0 ? <button type="button" disabled={saving} onClick={() => {
        setPlanning(false); setPicks(picks.slice(0, -1)); focusStage();
      }}><Undo2 size={16} /> Undo pick</button> :
        <span><Film size={16} /> 4 titles</span>}
      {winner ? <button type="button" disabled={saving} onClick={rematch}><RotateCcw size={16} /> Rematch</button> :
        pool.length > 4 ? <button type="button" onClick={() => start(draw, true)}><SlidersHorizontal size={16} /> Change four</button> :
        <button type="button" onClick={rematch}><Shuffle size={16} /> New draw</button>}
    </div>}
  </section>;
}
