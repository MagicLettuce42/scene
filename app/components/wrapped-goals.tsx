"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, BookOpen, Check, ChevronDown, Clapperboard, Film, Gamepad2, Target } from "lucide-react";
import { activeGoals, type GoalKind, type Targets } from "../../lib/entertainment-goals";
import type { HubProps } from "./scene-items";

const metrics = {
  films: { label: "Films watched", icon: Film },
  series: { label: "Series finished", icon: Clapperboard },
  games: { label: "Games finished", icon: Gamepad2 },
  chapters: { label: "Manga chapters", icon: BookOpen },
};
const format = (n: number) => n.toLocaleString("en-GB");
type Props = {
  year: number;
  currentYear: number;
  library: Pick<HubProps["library"], "goals" | "history" | "copyGoals">;
  openGoals: () => void;
};

export default function WrappedGoals({ year, currentYear, library, openGoals }: Props) {
  const [expanded, expand] = useState(true);
  const [choosing, choose] = useState(false);
  const [selected, select] = useState<GoalKind[]>([]);
  const [sent, setSent] = useState<GoalKind[]>([]);
  const [error, setError] = useState(false);
  const review = useRef<HTMLDivElement>(null);
  const wasChoosing = useRef(false);
  useEffect(() => {
    if (choosing === wasChoosing.current) return;
    wasChoosing.current = choosing;
    const box = review.current;
    if (!box) return;
    // When the controls replace the button, keep the review visible on small screens.
    box.querySelector<HTMLElement>(choosing ? "input:enabled" : "button, [role=status]")?.focus({ preventScroll: true });
    box.scrollIntoView({ block: "nearest" });
  }, [choosing]);
  const goals = activeGoals(library.history, year, library.goals[year] || {});
  if (!goals.length) return year === currentYear
    ? <button className="scene-row-link" onClick={openGoals}>Set yearly goals <Target size={18}/></button>
    : null;
  const next = year + 1;
  const existing = library.goals[next] || {};
  const reached = goals.filter(g => g.reached).length;
  const available = goals.filter(g => !existing[g.kind]);
  const picked = available.filter(g => selected.includes(g.kind));

  function submit() {
    const fields: Targets = {};
    for (const {kind, target} of picked) fields[kind] = target;
    if (!picked.length || !library.copyGoals(next, fields)) {
      setError(true);
      return;
    }
    setSent(picked.map(g => g.kind));
    choose(false);
  }
  return <section className="wr-goals" aria-label="Annual goals">
    <button className="wr-toggle" aria-expanded={expanded} onClick={() => expand(!expanded)}>
      <Target size={19}/>
      <strong>{year} goals</strong>
      <span>{reached} of {goals.length} reached</span>
      <ChevronDown size={17}/>
    </button>
    {expanded && <div className="wr-body">
      {goals.map(({kind, target, count, reached, remaining}) => {
        const {label, icon: Icon} = metrics[kind];
        return <div className="wr-stat" key={kind}>
          <span className="wr-icon"><Icon size={19}/></span>
          <div>
            <div className="wr-data"><b>{label}</b>
              <span><strong>{format(count)}</strong> / {format(target)}</span>
            </div>
            <div className="wr-track" role="progressbar" aria-label={label} aria-valuemin={0}
              aria-valuenow={Math.min(count, target)} aria-valuemax={target}
              aria-valuetext={format(count) + " of " + format(target)}>
              <i style={{width: Math.min(100, count / target * 100) + "%"}}/>
            </div>
            <small>{reached ? <><Check size={14}/>Goal reached</> : format(remaining) + " to go"}</small>
          </div>
        </div>;
      })}
      {next >= currentYear && next <= 2100 && <div className="wr-copy" ref={review}>
        {choosing ? <>
          <strong>Choose targets for {next}</strong>
          <p>Only the targets carry over. Progress starts fresh each year.</p>
          {goals.map(({kind, target}) => <label key={kind} data-kept={!!existing[kind]}>
            <input type="checkbox" disabled={!!existing[kind]}
              checked={!existing[kind] && selected.includes(kind)}
              onChange={e => select(e.target.checked ? [...selected, kind] : selected.filter(k => k !== kind))}/>
            <span>{metrics[kind].label}</span>
            <b>{existing[kind] ? "Keeping " + format(existing[kind]) : format(target)}</b>
          </label>)}
          <div className="wr-actions">
            <button onClick={() => choose(false)}>Cancel</button>
            <button className="wr-primary" disabled={!picked.length} onClick={submit}>
              Copy {picked.length} {picked.length === 1 ? "target" : "targets"}
            </button>
          </div>
          {error && <p role="alert">Couldn’t copy your targets. Please try again.</p>}
        </> : <>
          {sent.length > 0 && sent.every(kind => existing[kind]) && <p className="wr-notice" role="status" tabIndex={-1}>
            <Check size={16}/> {next} targets updated. Existing targets were kept.
          </p>}
          {available.length > 0 ?
            <button className="wr-primary" onClick={() => {
              select(available.map(g => g.kind)); setError(false); choose(true);
            }}>Choose targets for {next}<ArrowRight size={17}/></button>
            : !sent.length && <p>These targets are already set for {next}.</p>}
        </>}
      </div>}
    </div>}
  </section>;
}
