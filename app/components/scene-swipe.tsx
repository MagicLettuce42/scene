"use client";

import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from "react";
import {
  ArrowLeft, ArrowRight, ArrowUp, Bookmark, Check, CircleCheck, Film, Info, Layers3,
  RotateCcw, SlidersHorizontal, Sparkles, Tv, Undo2, X,
} from "lucide-react";
import { services, type Title } from "../../lib/catalogue";
import type { PersonalPick } from "../../lib/personal-recommendations";
import { moods, timeLimits } from "../../lib/tonight";
import {
  includedServices, noFilters, swipeDeck, swipeGesture, type SwipeAction, type SwipeChoice, type SwipeFilters,
} from "../../lib/swipe";
import TitleHero from "./title-hero";
import TitleSynopsis from "./title-synopsis";

const past = { save: "Saved", watched: "Watched", dismiss: "Dismissed" };
const serviceName = (key: string) => services.find(s => s.key === key)?.name || key;
const readable = (genre: string) => genre === "Science-Fiction" ? "Sci-Fi" : genre;

function runtime(title: Title) {
  const n = title.runtime;
  if (!n) return null;
  if (title.kind === "series") return n + " min / ep";
  return [n >= 60 && Math.floor(n / 60) + "h", n % 60 && n % 60 + "m"].filter(Boolean).join(" ");
}

function Sheet({ label, onClose, children, details = false }: {
  label: string; onClose: () => void; children: ReactNode; details?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog ref={ref} aria-label={label} className={details ? "modal title-modal swipe-details" : "swipe-sheet"}
      onCancel={e => { e.preventDefault(); onClose(); }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={details ? "modal-toolbar" : "swipe-sheet-bar"}>
        {details ? <span className="film-bar-name" aria-hidden="true">{label}</span> : <h2>{label}</h2>}
        <button type="button" className="close-dialog" aria-label="Close" onClick={onClose}><X size={21}/></button>
      </div>
      <div className={details ? "modal-inner" : "swipe-sheet-body"}>{children}</div>
    </dialog>
  );
}

function Filters({ picks, history, current, apply, close }: {
  picks: PersonalPick[]; history: SwipeChoice[]; current: SwipeFilters;
  apply: (filters: SwipeFilters) => void; close: () => void;
}) {
  const [draft, setDraft] = useState(current);
  const genres = [...new Set(picks.flatMap(p => p.title.genres))].sort();
  const available = [...new Set(picks.flatMap(p => includedServices(p.title).map(o => o.key)))];
  const left = swipeDeck(picks, draft, history).cards.length;
  return (
    <Sheet label="Filters" onClose={close}>
      <form className="swipe-fields" onSubmit={e => { e.preventDefault(); apply(draft); }}>
        <fieldset>
          <legend>Mood</legend>
          <div>{moods.map(m => (
            <button key={m.key} type="button" aria-pressed={draft.mood === m.key}
              onClick={() => setDraft({ ...draft, mood: m.key })}>{m.label}</button>
          ))}</div>
        </fieldset>
        <label>Genre
          <select value={draft.genre} onChange={e => setDraft({ ...draft, genre: e.target.value })}>
            <option value="">Any genre</option>
            {genres.map(g => <option key={g} value={g}>{readable(g)}</option>)}
          </select>
        </label>
        <label>Runtime per film or episode
          <select value={draft.minutes} onChange={e => setDraft({ ...draft, minutes: Number(e.target.value) })}>
            {timeLimits.map(t => <option value={t} key={t}>{t ? "Up to " + t + " minutes" : "Any length"}</option>)}
          </select>
        </label>
        <label>Streaming service
          <select value={draft.service} onChange={e => setDraft({ ...draft, service: e.target.value })}>
            <option value="">All services</option>
            {available.map(key => <option key={key} value={key}>{serviceName(key)}</option>)}
          </select>
        </label>
        <p role="status">{left ? left + (left === 1 ? " pick matches" : " picks match") : "No matches. Try a longer runtime or another service."}</p>
        <div className="swipe-pair">
          <button type="button" onClick={() => setDraft(noFilters)}>Clear filters</button>
          <button className="swipe-yellow" type="submit" disabled={!left}>Show picks</button>
        </div>
      </form>
    </Sheet>
  );
}

type Intent = SwipeAction | "details" | "undo";
const commands = [
  { id: "undo", label: "Undo", Icon: Undo2 },
  { id: "dismiss", label: "Dismiss", Icon: X, Arrow: ArrowLeft },
  { id: "details", label: "Details", Icon: Info, Arrow: ArrowUp },
  { id: "watched", label: "Watched", Icon: CircleCheck },
  { id: "save", label: "Save", Icon: Bookmark, Arrow: ArrowRight },
] as const;

function Art({ title }: { title: Title }) {
  const [failed, setFailed] = useState(false);
  const src = title.backdrop || title.poster;
  if (!src || failed) return <div className="swipe-fallback"><Film size={128} strokeWidth={0.8} /></div>;
  return (
    <div className={title.backdrop ? "swipe-art" : "swipe-art sw-portrait"}>
      {!title.backdrop && <img className="sw-blur" src={src} alt="" draggable={false}/>}
      <img className="sw-still" src={src} alt="" fetchPriority="high" draggable={false}
        ref={img => {
          // A cached or failed image can finish before the initial page hydrates.
          if (!img?.complete) return;
          if (!img.naturalWidth) setFailed(true);
          else img.setAttribute("data-ready", "");
        }}
        onError={() => setFailed(true)} onLoad={e => e.currentTarget.setAttribute("data-ready", "")}/>
    </div>
  );
}

export default function SceneSwipe({ picks }: { picks: PersonalPick[] }) {
  const [history, setHistory] = useState<SwipeChoice[]>([]);
  const [filters, setFilters] = useState(noFilters);
  const [panel, setPanel] = useState<"details" | "filters" | "session" | null>(null);
  const [notice, setNotice] = useState("");
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const lockedUntil = useRef(0);
  const heading = useId();
  const tips = useId();
  const { cards, total } = swipeDeck(picks, filters, history);
  const pick = cards[0], title = pick?.title;
  const selected = title && includedServices(title).find(o => !filters.service || filters.service === o.key);
  const remaining = cards.length, done = total - remaining;
  const saved = history.filter(h => h.action === "save");
  const active = [filters.mood !== "any", filters.genre, filters.minutes, filters.service].filter(Boolean).length;
  const last = history.at(-1);
  const reset = () => { setPanel(null); setHistory([]); setFilters(noFilters); setNotice(""); };

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 2100);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function act(action: Intent) {
    if (drag.current) return;
    if (action === "undo") {
      if (!last) return;
      setPanel(null);
      setHistory(history.slice(0, -1));
      setFilters(last.filters);
      setNotice("Restored " + last.title.name);
      lockedUntil.current = 0;
      return;
    }
    if (!title) return;
    if (action === "details") { setNotice(""); setPanel("details"); return; }
    // Ignore repeated keys and the extra tap after a flick, without delaying the save or Undo.
    if (performance.now() < lockedUntil.current) return;
    lockedUntil.current = performance.now() + 260;
    setPanel(null);
    setHistory([...history, { title, action, filters }]);
    setNotice(past[action] + " · " + title.name);
  }

  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (panel || e.defaultPrevented || e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey ||
          document.querySelector("dialog[open]") || (e.target instanceof Element &&
          e.target.closest("input,textarea,select,[contenteditable],aside,.legal-footer"))) return;
      const action = e.key === "ArrowRight" ? "save" : e.key === "ArrowLeft" ? "dismiss" : e.key === "ArrowUp" ? "details" : null;
      if (!action || !title) return;
      e.preventDefault();
      act(action);
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  });

  function start(e: PointerEvent<HTMLElement>) {
    if (!e.isPrimary || e.button !== 0 || panel || performance.now() < lockedUntil.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    e.currentTarget.dataset.drag = "start";
  }
  function move(e: PointerEvent<HTMLElement>) {
    const from = drag.current, el = e.currentTarget;
    if (!from || from.id !== e.pointerId) return;
    const x = e.clientX - from.x, y = e.clientY - from.y;
    el.style.setProperty("--sw-x", Math.max(-115, Math.min(115, x * .53)) + "px");
    el.style.setProperty("--sw-y", Math.max(-78, Math.min(25, y * .32)) + "px");
    el.dataset.drag = swipeGesture(x, y, el.clientWidth) || "start";
  }
  function finish(e: PointerEvent<HTMLElement>, cancel = false) {
    const from = drag.current, el = e.currentTarget;
    if (!from || from.id !== e.pointerId) return;
    drag.current = null;
    delete el.dataset.drag;
    el.style.removeProperty("--sw-x");
    el.style.removeProperty("--sw-y");
    if (cancel) return;
    const intent = swipeGesture(e.clientX - from.x, e.clientY - from.y, el.clientWidth);
    if (intent) act(intent);
  }

  return (
    <main id="main" tabIndex={-1} className="daylight-shell scene-app swipe-stage" data-theme="electric-yellow" data-title-style="cinema">
      <header className="swipe-top">
        <div className="sw-brand">
          <img alt="Scene" src="/branding/scene-acid.svg" draggable={false}/>
          <span>Swipe</span><small>Preview</small>
        </div>
        <div className="sw-tools">
          <button aria-label={"Session, " + saved.length + " saved"} onClick={() => setPanel("session")}>
            <Bookmark size={18} fill={saved.length ? "currentColor" : "none"}/>{saved.length}
          </button>
          <button onClick={() => setPanel("filters")} aria-label="Filters">
            <SlidersHorizontal size={18}/><span>Filters</span>{active > 0 && <b>{active}</b>}
          </button>
        </div>
      </header>

      {title ? (
        <article className="swipe-pick" key={title.id} aria-labelledby={heading} aria-describedby={tips}
          onPointerDown={start} onPointerMove={move} onPointerUp={e => finish(e)}
          onPointerCancel={e => finish(e, true)} onLostPointerCapture={e => finish(e, true)}>
          <p className="sr-only" id={tips}>Sample picks. Swipe right to save, left to dismiss or up for details. You can also use the arrows or buttons.</p>
          <Art title={title}/>
          <div className="swipe-shade"/>
          <div className="sw-cue" aria-hidden="true">
            <span data-for="save"><Bookmark size={26} fill="currentColor"/>Save</span>
            <span data-for="dismiss"><X size={26}/>Dismiss</span>
            <span data-for="details"><ArrowUp size={26}/>Details</span>
          </div>
          <div className="sw-copy" aria-live="polite" aria-atomic="true">
            <p className="sw-reason"><Sparkles size={17} fill="currentColor"/>{pick.reason}</p>
            <h1 id={heading} data-long={title.name.length > 16}>{title.name}</h1>
            <div className="sw-meta">
              <span>{title.kind === "movie" ? <Film size={17}/> : <Tv size={17}/>}{title.kind === "movie" ? "Film" : "TV series"}</span>
              {title.year && <span>{title.year}</span>}
              {title.runtime && <span>{runtime(title)}</span>}
              <span>{title.genres.slice(0, 2).map(readable).join(" · ")}</span>
            </div>
            <p className="sw-summary">{title.summary}</p>
            {selected && <p className="sw-service"><span>Watch on</span><strong>{serviceName(selected.key)}</strong><small>UK preview</small></p>}
          </div>
        </article>
      ) : (
        <section className="sw-empty">
          <Layers3 size={42} />
          <h1>{active ? "No more matches" : "That’s the last pick"}</h1>
          <p>{active ? "Try a different mood or a longer runtime." : "You saved " + saved.length + " and marked " + history.filter(h => h.action === "watched").length + " watched."}</p>
          <div className="swipe-pair">
            <button onClick={() => setPanel("session")}>View session</button>
            {active ? <button className="swipe-yellow" onClick={() => setFilters(noFilters)}>Clear filters</button>
              : <button className="swipe-yellow" onClick={reset}><RotateCcw size={17}/> Start again</button>}
          </div>
        </section>
      )}

      <div className="sw-progress">
        <div aria-hidden="true">{Array.from({length: total}, (_, i) => <i key={i} data-filled={i <= done}/>)}</div>
        <span>{Math.min(done + 1, total)} <em>/</em> {total}</span>
      </div>
      <div className="sw-dock" role="group" aria-label="Swipe actions">
        {commands.map(command => (
          <button key={command.id} className={"sw-cmd sw-" + command.id} aria-label={command.label}
            aria-keyshortcuts={command.id === "dismiss" ? "ArrowLeft" : command.id === "details" ? "ArrowUp" : command.id === "save" ? "ArrowRight" : undefined}
            disabled={command.id === "undo" ? !last : !title} onClick={() => act(command.id)}>
            <span><command.Icon aria-hidden="true" size={24} /></span>{command.label}
            {"Arrow" in command && <kbd><command.Arrow size={15} aria-hidden="true"/></kbd>}
          </button>
        ))}
      </div>
      <div className="sw-notice" role="status">{notice && <span><Check size={17}/>{notice}</span>}</div>
      {panel === "filters" && <Filters picks={picks} history={history} current={filters}
        apply={value => { setFilters(value); setPanel(null); setNotice(""); }} close={() => setPanel(null)}/>}
      {panel === "details" && title && (
        <Sheet details label={title.name} onClose={() => setPanel(null)}>
          <TitleHero title={title}/>
          <div className="film-body">
            <div className="film-actions">
              <button className="film-primary" onClick={() => act("save")}><Bookmark/>Save</button>
              <button onClick={() => act("watched")}><CircleCheck/>Watched</button>
            </div>
            <TitleSynopsis text={title.summary} hidden={false}/>
            <p className="sw-sample">Sample UK services · {includedServices(title).map(o => serviceName(o.key)).join(", ")}</p>
          </div>
        </Sheet>
      )}
      {panel === "session" && (
        <Sheet label="Your session" onClose={() => setPanel(null)}>
          <p>Sample picks and UK services. Changes stay in this preview until you reload.</p>
          {!last ? <p>Swipe right to save, left to dismiss or up for details. You can also use the arrow keys or buttons.</p> :
            <>
              <ul className="sw-history">{[...history].reverse().map(h =>
                <li key={h.title.id}><strong>{h.title.name}</strong><span>{past[h.action]}</span></li>)}</ul>
              <div className="swipe-pair">
                <button onClick={() => act("undo")}><Undo2 size={17}/> Undo last</button>
                <button onClick={reset}>Reset preview</button>
              </div>
            </>}
        </Sheet>
      )}
    </main>
  );
}
