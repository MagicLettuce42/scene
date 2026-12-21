"use client";

import { useState } from "react";
import { ArrowLeft, Check, Layers, Pencil, Sparkles } from "lucide-react";
import type { PersonalCollection } from "../../lib/collections";
import { gamePlatforms, type GamePlatform } from "../../lib/gaming-state";
import type { ShelfItem } from "../../lib/scene-shelf";
import { describeRules, durations, formatNames, genresFor, collectionMatch, stagesFor, type SmartRules } from "../../lib/smart-collections";
import { Cover, ItemRow, type HubProps } from "./scene-items";
import SelectControl from "./select-control";

type Props = Pick<HubProps, "library"> & {
  items: ShelfItem[];
  now: Date;
  view: (item: ShelfItem) => void;
  collection?: PersonalCollection;
  show: (item: ShelfItem) => void;
  open: (id: string) => void;
};

function suggestedName(rules: SmartRules) {
  if (rules.format === "movie" && rules.minutes) return "Films up to " + rules.minutes + " min";
  if (rules.stage === "active") return ({ all: "In progress", movie: "Films", series: "Now watching",
    game: "Now playing", manga: "Now reading" })[rules.format];
  return [formatNames[rules.format], rules.stage !== "any" && stagesFor(rules.format)[rules.stage]].filter(Boolean).join(" · ");
}

function Summary({ rules, matches }: { rules: SmartRules; matches: ShelfItem[] }) {
  const covers = matches.filter(i => i.format === "game" ? i.game.image : i.format === "manga" ? i.manga.poster : i.title.poster).slice(0, 3);
  return (
    <div className="smart-summary">
      <div aria-live="polite" aria-atomic="true">
        <span className="smart-label"><Sparkles size={15} /> Auto-updating</span>
        <strong>{matches.length === 1 ? "1 match" : matches.length + " matches"}</strong>
        <span>{describeRules(rules)}</span>
      </div>
      <div className="smart-fan" aria-hidden="true">
        {covers.length ? covers.map(item => (
          <span className="scene-thumbnail" key={item.key}><Cover item={item} priority /></span>
        )) : <Layers size={52} strokeWidth={1.3} />}
      </div>
    </div>
  );
}

export default function SmartCollection({ items, collection, library, open, show, view, now }: Props) {
  const [editing, setEditing] = useState(!collection);
  const [confirm, setConfirm] = useState(false);
  const [name, setName] = useState(collection?.name || "");
  const [draft, setDraft] = useState<SmartRules>(collection?.rules ?? {
    format: "movie", stage: "saved", minutes: 90, ...(library.selected.length ? { onServices: true } : {}),
  });
  const rules = editing ? draft : collection!.rules!;
  const { format } = rules;
  const stages = stagesFor(format);
  const pending: ShelfItem[] = [];
  const matches: { item: ShelfItem; reason: string }[] = [];
  for (const item of items) {
    const result = collectionMatch(item, rules, library.selected, now, library.region);
    if (result?.pending) pending.push(item);
    else if (result) matches.push({ item, reason: result.reason });
  }
  const genres = new Set(items.filter(i => i.format === format).flatMap(genresFor)
    .filter(g => g && g.length <= 80 && g === g.trim()));
  if (rules.genre) genres.add(rules.genre);
  const hint = format === "game" && !library.gamingEnabled ? "Turn on Gaming to see games here."
    : rules.onServices && !library.selected.length ? "Choose streaming services in your profile or switch off the services filter."
    : !matches.length && !pending.length ? "No matches yet. Titles will appear here when they fit these rules." : "";
  const summary = <Summary rules={rules} matches={matches.map(m => m.item)} />;
  const recheck = pending.length > 0 && (
    <details className="smart-recheck smart-wide">
      <summary>Check availability ({pending.length})</summary>
      <p>These titles fit your other rules. They’ll appear here when Scene confirms a free or included listing on your services. Open a title to check again.</p>
      {pending.map(item => <ItemRow key={item.key} item={item} sub="Check availability" click={() => view(item)} />)}
    </details>
  );
  const back = <button className="world-back" onClick={() => open("")}><ArrowLeft size={16} />All collections</button>;

  if (!editing && collection) return (
    <section className="my-collections smart-detail">
      {back}
      <div className="scene-heading">
        <h2>{collection.name}</h2>
        <button onClick={() => { setDraft(rules); setName(collection.name); setEditing(true); }}>
          <Pencil size={16} />Edit rules
        </button>
      </div>
      {summary}
      {hint && <p>{hint}</p>}
      <div className="library-group">
        {matches.map(({item, reason}) => (
          <ItemRow key={item.key} item={item} sub={reason} click={() => show(item)} />
        ))}
      </div>
      {recheck}
    </section>
  );

  return (
    <section className="my-collections smart-detail">
      <div className="scene-heading">
        <h2>{collection ? "Edit rules" : "Smart collection"}</h2>
        <button onClick={() => { setConfirm(false); if (collection) setEditing(false); else open(""); }}>Cancel</button>
      </div>
      <p>Choose rules and Scene will keep this collection up to date as your library changes.</p>
      <form className="smart-builder" onSubmit={e => {
        e.preventDefault();
        const id = library.saveSmartCollection(name.trim() || suggestedName(rules), rules, collection?.id);
        if (id) { setEditing(false); setConfirm(false); open(id); }
      }}>
        {summary}
        <label className="smart-wide">Collection name
          <input maxLength={50} value={name} placeholder={suggestedName(rules)} onChange={e => setName(e.target.value)} />
        </label>
        <label>Format
          <SelectControl value={format} onChange={e => {
            const next = e.target.value as SmartRules["format"];
            setDraft({ format: next, stage: Object.hasOwn(stagesFor(next), rules.stage) ? rules.stage : "any" });
          }}>
            {Object.entries(formatNames).filter(([id]) => id !== "game" || library.gamingEnabled || format === "game")
              .map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </SelectControl>
        </label>
        <label>Status
          <SelectControl value={rules.stage} onChange={e => setDraft({ ...rules, stage: e.target.value as SmartRules["stage"] })}>
            {Object.entries(stages).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </SelectControl>
        </label>
        {format === "movie" && <label>Runtime
          <SelectControl value={rules.minutes || ""} onChange={e => setDraft({ ...rules, minutes: Number(e.target.value) || undefined })}>
            <option value="">Any length</option>
            {durations.map(n => <option key={n} value={n}>Up to {n} min</option>)}
          </SelectControl>
        </label>}
        {format === "game" && <label>Platform
          <SelectControl value={rules.platform || ""} onChange={e => setDraft({ ...rules, platform: e.target.value as GamePlatform || undefined })}>
            <option value="">Any platform</option>
            {gamePlatforms.map(p => <option key={p.id} value={p.id}>{p.short}</option>)}
          </SelectControl>
        </label>}
        {(format === "movie" || format === "series" || format === "game") && <label className={format === "series" ? "smart-wide" : ""}>Genre
          <SelectControl value={rules.genre || ""} onChange={e => setDraft({ ...rules, genre: e.target.value || undefined })}>
            <option value="">Any genre</option>
            {[...genres].sort().map(g => <option key={g}>{g}</option>)}
          </SelectControl>
        </label>}
        {(format === "movie" || format === "series") && (
          <button type="button" className="smart-toggle smart-wide" role="switch" aria-checked={!!rules.onServices}
            aria-label="On my services" onClick={() => setDraft({ ...rules, onServices: rules.onServices ? undefined : true })}>
            <span>On my services<small>Subscription and free listings only</small></span>
            <span aria-hidden="true" />
          </button>
        )}
        {recheck}
        {hint && <p className="smart-wide">{hint}</p>}
        <button type="submit" className="scene-primary smart-wide" disabled={!collection && library.collections.length >= 20}>
          <Check size={18} />{collection ? "Save changes" : "Save smart collection"}
        </button>
      </form>
      {collection && (confirm ? (
        <>
          <p>Delete this collection? Your titles will stay in your library.</p>
          <button className="text-button" onClick={() => { if (library.deleteCollection(collection.id)) open(""); }}>Confirm deletion</button>
          <button className="text-button" onClick={() => setConfirm(false)}>Keep collection</button>
        </>
      ) : <button className="text-button" onClick={() => setConfirm(true)}>Delete collection</button>)}
    </section>
  );
}
