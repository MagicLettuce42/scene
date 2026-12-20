"use client";

import { useRef, useState, type FormEvent } from "react";
import { Check, Clock3, Gamepad2, MonitorPlay, Pencil, Plus, Trash2 } from "lucide-react";
import { maxHours, platformChoices, playTime, progressDiff, type GameStats } from "../../lib/game-progress";
import type { Game } from "../../lib/gaming-state";
import type { useLibrarySync } from "../../lib/use-library-sync";
import { GameAwardsButton } from "./game-guide-access";

export type GameProgressLibrary = Pick<ReturnType<typeof useLibrarySync>, "gameProgress" | "setGameProgress">;
type Props = { library: GameProgressLibrary; game: Game };

function ProgressDial({ percent }: { percent?: number }) {
  return <div className="gp-dial">
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="44" />
      {percent != null && percent > 0 &&
        <circle pathLength="100" cx="50" cy="50" r="44" strokeDasharray={percent + " 100"} />}
    </svg>
    <b>{percent != null ? percent + "%" : "—"}</b><small>Complete</small>
  </div>;
}

export default function GameProgress({ library, game }: Props) {
  const saved = library.gameProgress[game.id];
  const [base, edit] = useState<GameStats | null>(null);
  const [confirm, ask] = useState(false);
  const [message, report] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  function close() {
    edit(null);
    ask(false);
    report("");
    requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
  }
  function save(stats: GameStats) {
    if (!base) return;
    const patch = progressDiff(base, stats);
    const changed = progressDiff(base, saved || {});
    if (Object.keys(patch).some(k => Object.hasOwn(changed, k)) || (confirm && Object.keys(changed).length)) {
      report("Progress changed on another device. Cancel and reopen to see the latest values.");
      return;
    }
    if (!Object.keys(patch).length || library.setGameProgress(game.id, patch)) close();
    else report("Couldn’t save game progress. Check your library and try again.");
  }
  return (
    <section className="game-progress" aria-label="Game progress">
      <div className="gp-top">
        <strong><Gamepad2 size={21} aria-hidden="true" />Game progress</strong>
        {!base && saved && <button type="button" ref={trigger} onClick={() => edit(saved)} aria-label="Edit progress">
          <Pencil size={16} aria-hidden="true" />Edit</button>}
      </div>
      {base ? <>
        <div hidden={confirm}>
          <Editor game={game} base={base} save={save} cancel={close} clear={() => { ask(true); report(""); }} />
        </div>
        {confirm && <div className="gp-confirm">
          Clear playtime, completion and platform for {game.name}? Your status, notes and guide awards will stay.
          <div className="gp-actions">
            <button type="button" onClick={() => { ask(false); report(""); }}>Keep progress</button>
            <button type="button" className="gp-danger" onClick={() => save({})}>Confirm clear</button>
          </div>
        </div>}
      </> : <>
        {saved ? <div className="gp-summary" aria-live="polite">
          <ProgressDial percent={saved.percent} />
          <div className="gp-stats">
            <div><Clock3 aria-hidden="true" /><span>Time played</span><b>{saved.minutes == null ? "—" : playTime(saved.minutes)}</b></div>
            <div><MonitorPlay aria-hidden="true" /><span>Platform</span><b>{saved.platform || "—"}</b></div>
          </div>
        </div> : <div className="gp-start">
          <span>Log time played, completion and platform.</span>
          <button type="button" ref={trigger} onClick={() => edit({})}><Plus size={17} />Add progress</button>
        </div>}
        <GameAwardsButton game={game} platform={saved?.platform} />
      </>}
      {message && <div role="alert" className="gp-error">{message}</div>}
    </section>
  );
}

function Editor({ game, base, save, cancel, clear }: {
  game: Game; base: GameStats; save: (stats: GameStats) => void; cancel: () => void; clear: () => void;
}) {
  const [hours, setHours] = useState(base.minutes == null ? "" : String(Math.floor(base.minutes / 60)));
  const [minutes, setMinutes] = useState(base.minutes == null ? "" : String(base.minutes % 60));
  const [percent, setPercent] = useState(String(base.percent ?? ""));
  const [platform, setPlatform] = useState(base.platform || "");
  const [error, warn] = useState("");
  const total = Number(hours) * 60 + Number(minutes);
  const validTime = /^\d{0,5}$/.test(hours) && /^\d{0,2}$/.test(minutes) && Number(minutes) < 60;
  function add(amount: number) {
    if (!validTime || total + amount >= (maxHours + 1) * 60) {
      warn("Use up to 99,999 hours and 59 minutes.");
      return;
    }
    warn("");
    setHours(String(Math.floor((total + amount) / 60)));
    setMinutes(String((total + amount) % 60));
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!validTime) return warn("Use whole hours up to 99,999 and minutes from 0 to 59.");
    if (!/^\d{0,3}$/.test(percent) || Number(percent) > 100) return warn("Enter a whole percentage from 0 to 100.");
    if (!hours && !minutes && !percent && !platform) return warn("Add at least one detail or cancel.");
    warn("");
    save({
      ...(hours || minutes ? { minutes: total } : {}),
      ...(percent ? { percent: Number(percent) } : {}),
      ...(platform ? { platform } : {}),
    });
  }
  return <form className="gp-editor" onSubmit={submit}>
    <div className="gp-pair">
      <label>Hours<input inputMode="numeric" value={hours} placeholder="0" onChange={e => setHours(e.target.value)} /></label>
      <label>Minutes<input inputMode="numeric" value={minutes} placeholder="0" onChange={e => setMinutes(e.target.value)} /></label>
    </div>
    <div className="gp-pair">
      <button type="button" onClick={() => add(30)}>+30 min</button>
      <button type="button" onClick={() => add(60)}>+1 hour</button>
    </div>
    <label className="gp-percentage">Completion
      <span><input aria-label="Completion percentage" inputMode="numeric" value={percent} placeholder="—"
        onChange={e => setPercent(e.target.value)} />%</span>
    </label>
    <input type="range" aria-label="Adjust completion" min="0" max="100" step="1"
      value={Number(percent) || 0} onChange={e => setPercent(e.target.value)} />
    <label>Platform
      <select value={platform} onChange={e => setPlatform(e.target.value)}>
        <option value="">Not set</option>
        {platformChoices(game, base.platform).map(value => <option key={value} value={value}>{value}</option>)}
      </select>
    </label>
    <div className="gp-hint">All fields are optional. Your game status stays the same.</div>
    {error && <div role="alert" className="gp-error">{error}</div>}
    <div className="gp-actions">
      {!!Object.keys(base).length && <button type="button" aria-label="Clear progress" className="gp-delete" onClick={clear}><Trash2 size={17} /></button>}
      <button type="button" onClick={cancel}>Cancel</button>
      <button type="submit" className="gp-save"><Check size={17} />Save progress</button>
    </div>
  </form>;
}
