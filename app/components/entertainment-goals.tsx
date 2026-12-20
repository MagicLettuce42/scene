"use client";

import { useRef, useState, type FormEvent } from "react";
import { BookOpen, Check, ChevronDown, ChevronRight, Film, Gamepad2, LockKeyhole, Pause, Pencil, Plus,
  Target, Trophy, Tv } from "lucide-react";
import { activeGoals, goalCounts, goalKinds, maxTarget, type GoalPatch, type Targets } from "../../lib/entertainment-goals";
import type { useLibrarySync } from "../../lib/use-library-sync";

type Library = Pick<ReturnType<typeof useLibrarySync>, "goals" | "setGoals" | "history" | "historyOff" | "gamingEnabled">;
const categories = {
  films: { label: "Films watched", icon: Film },
  series: { label: "Series finished", icon: Tv },
  games: { label: "Games finished", icon: Gamepad2 },
  chapters: { label: "Manga chapters", icon: BookOpen },
};
const format = (value: number) => value.toLocaleString("en-GB");

export function GoalsShortcut({ year, library, open }: { year: number; library: Library; open: () => void }) {
  const targets = library.goals[year];
  const goals = targets ? activeGoals(library.history, year, targets) : [];
  const reached = goals.filter(goal => goal.reached).length;
  return <button className="goals-shortcut" type="button" aria-haspopup="dialog" onClick={open}>
    <Target size={21} aria-hidden="true" />
    <span><strong>Entertainment goals</strong>
      <small>{year} · {goals.length ? reached + " of " + goals.length + " reached" : "Set yearly targets"}</small>
    </span>
    {!!goals.length && <span className="eg-ticks" aria-hidden="true">
      {goals.map(g => <i key={g.kind} data-reached={g.reached} />)}
    </span>}
    <ChevronRight size={19} aria-hidden="true" />
  </button>;
}

export default function EntertainmentGoals({ library, currentYear }: { library: Library; currentYear: number }) {
  const [chosen, choose] = useState<number | null>(null);
  const [editing, edit] = useState<number | null>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const year = editing ?? chosen ?? currentYear;
  const years = [...new Set([currentYear, currentYear + 1, year, ...Object.keys(library.goals).map(Number)])].sort((a,b) => a-b);
  const targets = library.goals[year] || {};
  const goals = activeGoals(library.history, year, targets);
  const reached = goals.filter(g => g.reached).length;
  const complete = goals.length > 0 && reached === goals.length;
  const future = year > currentYear;
  function finish() {
    edit(null);
    choose(year);
    requestAnimationFrame(() => opener.current?.focus({preventScroll: true}));
  }

  return <section className="entertainment-goals" aria-label="Yearly targets">
    <div className="eg-toolbar">
      <span><LockKeyhole size={15} aria-hidden="true" />Private</span>
      <label className="eg-year">{year}<ChevronDown size={16} aria-hidden="true" />
        <select aria-label="Goal year" value={year} disabled={editing != null} onChange={e => choose(Number(e.target.value))}>
          {years.map(y => <option key={y} value={y}>{y}</option>)}
        </select>
      </label>
    </div>
    {library.historyOff && <div className="eg-paused" role="status">
      <Pause size={17} aria-hidden="true" /><span>Activity history is paused. New activity won’t count until you resume it in Wrapped.</span>
    </div>}
    {editing != null ? <Editor year={year} library={library} finish={finish} /> : <>
      <div className="eg-banner" role="status">
        <div>
          <small>{year} · {complete ? "All goals reached" : "Your goals"}</small>
          <strong>{goals.length ? reached + " of " + goals.length + " reached" : "Pick your targets"}</strong>
          <span>{future ? "Tracking starts on 1 January " + year + "."
            : complete ? "Every target met. Keep going for fun."
            : !goals.length ? "Choose what you’d like to finish this year."
            : year < currentYear ? "Your year in Scene." : "Updated from your activity in Scene."}</span>
        </div>
        <div className="eg-medal" aria-hidden="true"><Trophy strokeWidth={1.7} /></div>
      </div>
      <div className="eg-rows">
        {goals.map(({ kind, target, count, remaining, reached }) => {
          const { label, icon: Icon } = categories[kind];
          return <div key={kind} data-kind={kind} className="eg-goal">
            <span className="eg-icon"><Icon size={19} aria-hidden="true" /></span>
            <div>
              <div className="eg-data"><b>{label}</b><span><strong>{format(count)}</strong> / {format(target)}</span></div>
              <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={target}
                aria-valuenow={Math.min(count, target)} aria-valuetext={format(count) + " of " + format(target)} className="eg-track">
                <i style={{ width: Math.min(100, count / target * 100) + "%" }} />
              </div>
              <small>{reached ? <><Check size={14} aria-hidden="true" />Goal reached</> : format(remaining) + " to go"}</small>
            </div>
          </div>;
        })}
      </div>
      {year >= currentYear && <button className="eg-primary" type="button" ref={opener} onClick={() => edit(year)}>
        {goals.length ? <><Pencil size={16} />Edit goals</> : <><Plus size={18} />Set goals</>}
      </button>}
    </>}
    <details className="eg-help">
      <summary>What counts towards my goals?</summary>
      <p>Mark a film or a whole series Watched, set a game to Finished or update your manga chapters.
        Individual episodes and playtime don’t count as finishes. Each title counts once per year.</p>
      <p>Goals use the last 3,000 changes in your private activity history. Series finishes start with this feature.
        Imports and activity logged while paused are excluded. Clearing history in Wrapped resets counts and keeps your targets.</p>
    </details>
  </section>;
}

function Editor({ year, library, finish }: { year: number; library: Library; finish: () => void }) {
  const [initial] = useState<Targets>(() => library.goals[year] || {});
  const [error, warn] = useState("");
  const [confirm, ask] = useState(false);
  const counts = goalCounts(library.history, year);
  const kinds = goalKinds.filter(kind => kind !== "games" || library.gamingEnabled || !!initial.games);

  function save(fields: GoalPatch) {
    const now = library.goals[year] || {};
    if (goalKinds.some(k => fields[k] !== undefined && now[k] !== initial[k])) {
      warn("A target changed on another device. Cancel and reopen to see the latest goals.");
      return;
    }
    if (Object.keys(fields).length && !library.setGoals(year, fields)) {
      warn("Couldn’t save these goals. Try again.");
      return;
    }
    finish();
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const patch: GoalPatch = {};
    let active = 0;
    for (const kind of kinds) {
      const text = String(data.get(kind) ?? "").trim();
      if (text && (!/^\d+$/.test(text) || Number(text) < 1 || Number(text) > maxTarget)) {
        warn("Use a whole number from 1 to " + format(maxTarget) + " for " + categories[kind].label.toLowerCase() + ".");
        return;
      }
      const target = text ? Number(text) : null;
      if (target) active++;
      if ((initial[kind] ?? null) !== target) patch[kind] = target;
    }
    if (active) save(patch);
    else if (Object.keys(initial).length) ask(true);
    else warn("Choose at least one target to get started.");
  }
  return <>
    <form hidden={confirm} onSubmit={submit} onChange={() => warn("")}>
      <p>Set your {year} targets. Leave a field blank to skip it or remove its goal.</p>
      {kinds.map(kind => {
        const { label, icon: Icon } = categories[kind];
        return <label key={kind} className="eg-field" data-kind={kind}>
          <span className="eg-icon"><Icon size={19} aria-hidden="true" /></span>
          <span>{label}<small>{format(counts[kind])} logged</small></span>
          <input aria-label={label} name={kind} defaultValue={initial[kind] ?? ""} inputMode="numeric" placeholder="—" autoComplete="off" />
        </label>;
      })}
      <div className="eg-actions">
        <button type="button" onClick={finish}>Cancel</button>
        <button type="submit" className="eg-primary"><Check size={18} />Save goals</button>
      </div>
      {!!Object.keys(initial).length && <button type="button" className="eg-remove" onClick={() => { warn(""); ask(true); }}>Remove goals</button>}
    </form>
    {confirm && <div className="eg-confirm">
      <p>Remove all your {year} targets? Your activity history and other years will stay.</p>
      <div className="eg-actions">
        <button type="button" onClick={() => { ask(false); warn(""); }}>Keep goals</button>
        <button type="button" className="eg-primary"
          onClick={() => save(Object.fromEntries(Object.keys(initial).map(k => [k, null])))}>Confirm removal</button>
      </div>
    </div>}
    {error && <div role="alert" className="eg-error">{error}</div>}
  </>;
}
