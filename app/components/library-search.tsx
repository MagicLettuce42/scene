"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { BookOpen, Check, ChevronDown, ChevronRight, Film, Gamepad2, Search, Tv, X } from "lucide-react";
import { findLibrary, formats, libraryIndex, libraryMeta, type Format, type Stage } from "../../lib/library-search";
import type { ShelfItem } from "../../lib/scene-shelf";

const stages: Stage[] = ["All statuses", "In progress", "Saved", "Finished"];
const icons = { movie: Film, series: Tv, manga: BookOpen, game: Gamepad2 };
const pageSize = 24;
type Props = {
  items: ShelfItem[];
  gaming: boolean;
  active: boolean;
  toggle: (value: boolean) => void;
  cover: (item: ShelfItem) => ReactNode;
  view?: (item: ShelfItem) => void;
  imported?: boolean;
  spoilerFree?: boolean;
};

export default function LibrarySearch({items, gaming, active, toggle, cover, view, imported, spoilerFree}: Props) {
  const [query, setQuery] = useState("");
  const [format, setFormat] = useState<Format>("all");
  const [stage, setStage] = useState<Stage>("All statuses");
  const [limit, setLimit] = useState(pageSize);
  const [opened, setOpened] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const index = useMemo(() => active ? libraryIndex(items) : [], [items, active]);
  const allowed = (Object.keys(formats) as Format[]).filter(f =>
    (f !== "game" || gaming) && (!imported || (f !== "game" && f !== "manga")));
  const current = allowed.includes(format) ? format : "all";
  const matches = findLibrary(index, query, current, stage);
  const filtered = !!query || current !== "all" || stage !== "All statuses";
  function resetPage() { setLimit(pageSize); setOpened(""); }
  function clear() { setQuery(""); setStage("All statuses"); setFormat("all"); resetPage(); }
  function exit() { clear(); toggle(false); }
  return <div className="lib-find" onKeyDown={e => {
    if (e.key === "Escape" && active) {
      e.preventDefault(); e.stopPropagation();
      if (query) { setQuery(""); resetPage(); input.current?.focus(); }
      else { input.current?.blur(); exit(); }
    }
  }}>
    <div className="lf-line">
      <div className="lf-input">
        <Search size={19} aria-hidden="true" />
        <input ref={input} type="search" maxLength={140} autoComplete="off" spellCheck={false}
          placeholder={imported ? "Search imported titles" : "Search your library"}
          aria-label={imported ? "Search imported titles" : "Search your library"}
          onFocus={() => toggle(true)} onClick={() => toggle(true)}
          value={query} onChange={e => { toggle(true); setQuery(e.target.value); resetPage(); }}/>
        {query && <button type="button" aria-label="Clear search" onClick={() => {
          setQuery(""); resetPage(); input.current?.focus();
        }}><X size={17} /></button>}
      </div>
      {active && <button type="button" onClick={exit}>{imported ? "Back" : "Done"}</button>}
    </div>
    {active && <>
      <div className="lf-filters" role="group" aria-label="Format">
        {allowed.map(f => <button type="button" key={f} aria-pressed={current === f}
          onClick={() => { setFormat(f); resetPage(); }}>{formats[f]}</button>)}
      </div>
      <div className="lf-summary">
        <strong aria-live="polite">{matches.length} {matches.length === 1 ? "title" : "titles"}</strong>
        <label><select aria-label="Library status" value={stage}
          onChange={e => { setStage(e.target.value as Stage); resetPage(); }}>
          {stages.map(s => <option key={s}>{s}</option>)}
        </select><ChevronDown size={15} /></label>
      </div>
      <div className="lf-results">
        {matches.slice(0, limit).map(item => {
          const Icon = icons[item.format];
          const expanded = item.key === opened;
          const summary = "title" in item ? item.title.summary : item.format === "game" ? item.game.summary : item.manga.summary;
          return <div className="lf-result" key={item.key}>
            <button type="button" aria-expanded={view ? undefined : expanded} onClick={() => {
              if (view) view(item); else setOpened(expanded ? "" : item.key);
            }}>
              <span className="lf-art" aria-hidden="true">{cover(item)}</span>
              <span className="lf-info">
                <strong>{item.name}</strong>
                <span><Icon size={15} aria-hidden="true"/>{libraryMeta(item)}</span>
                <small data-stage={item.group}>
                  {item.group === "Finished" ? <Check size={13}/> : <i/>}
                  {item.group}
                </small>
              </span>
              {expanded ? <ChevronDown size={17}/> : <ChevronRight size={17}/>}
            </button>
            {expanded && !view && <div className="lf-detail">
              <strong>{item.name}</strong>
              <p>{libraryMeta(item)}{"title" in item && item.title.runtime ? " · " + item.title.runtime + " min" : ""}</p>
              {item.group === "In progress" && <p>{item.subtitle}</p>}
              {!spoilerFree && summary && <p>{summary}</p>}
            </div>}
          </div>;
        })}
      </div>
      {matches.length > limit && <button type="button" className="lf-more" onClick={() => setLimit(n => n + pageSize)}>
        Show {Math.min(pageSize, matches.length - limit)} more
      </button>}
      {!matches.length && <div className="lf-empty">
        <Search size={26}/><strong>{filtered ? "No matching titles" : "No titles yet"}</strong>
        {filtered && <button type="button" onClick={clear}>Clear search and filters</button>}
      </div>}
    </>}
  </div>;
}
