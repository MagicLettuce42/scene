"use client";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowUpRight, BookOpen, Check, ChevronDown, Eye, Layers, MapPin, Minus,
  Plus, RotateCcw, Search, Star, Trophy, X,
} from "lucide-react";
import type { Guide, GuideProgress } from "../../lib/game-guides";
import {
  complete, heading, locations, locked, matches, readProgress, searchable, xboxEntries,
  type Entry, type GuideData, type Pin, type Section,
} from "../../lib/game-guide-content";
import GuideMap from "./game-guide-map";
import SelectControl from "./select-control";

type Props = {
  guide: Guide;
  preferXbox?: boolean;
  showAwards?: boolean;
  progress: GuideProgress;
  save: (values: GuideProgress, replace?: boolean) => boolean;
};
type Atlas = { pins: Entry[]; land: string };
const sections = [
  ["story", "Story", "Story walkthrough", BookOpen],
  ["side", "Side jobs", "Side jobs & errands", Layers],
  ["locations", "Locations", "Locations", MapPin],
  ["goals", "Goals", "100% completion", Star],
  ["trophy", "Awards", "PS5 trophies", Trophy],
] as const;

function Source({ url, children }: { url?: string; children: ReactNode }) {
  return url?.startsWith("https://") ?
    <a target="_blank" rel="noreferrer" href={url}>{children}<ArrowUpRight size={15} /></a> : null;
}
async function resource<T>(guide: Guide, name: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch("/guides/" + guide.id + "/" + name + ".json", { signal });
  if (!response.ok) throw Error("Unavailable guide");
  return response.json();
}
async function getAtlas(guide: Guide, data: GuideData, signal?: AbortSignal): Promise<Atlas> {
  const [rows, land] = await Promise.all([
    resource<Pin[]>(guide, "locations", signal), resource<string>(guide, "coast", signal),
  ]);
  if (rows.length !== guide.counts.l || typeof land !== "string") throw Error("Incomplete map");
  return { pins: locations(rows, data.categories), land };
}

export default function GameGuide(props: Props) {
  const { guide } = props;
  const [data, setData] = useState<GuideData>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    resource<GuideData>(guide, "guide", controller.signal).then(result => {
      if (result.version !== 1 || !result.entries?.length) throw Error("Incomplete guide");
      if (!controller.signal.aborted) setData(result);
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [guide, attempt]);
  if (failed) return <div className="gg-wait" role="alert">Couldn’t load the guide. Your progress is safe.{" "}
    <button className="text-button" onClick={() => { setFailed(false); retry(a => a + 1); }}>Try again</button></div>;
  if (!data) return <p className="gg-wait" role="status">Loading {guide.name}…</p>;
  return <Reader {...props} data={data} />;
}

function Counter({ item, amount, change }: { item: Entry; amount: number; change: (amount: number) => void }) {
  const max = item.max || item.target!;
  const [draft, setDraft] = useState<string | null>(null);
  const value = Math.min(max, Math.max(0, Math.floor(Number(draft || 0))));
  return (
    <div className="gg-counter">
      <button aria-label={"Decrease " + item.name} disabled={amount === 0} onClick={() => change(amount - 1)}>
        <Minus size={17} />
      </button>
      <input type="number" inputMode="numeric" min={0} max={max} value={draft ?? amount}
        aria-label={item.name + " total"} onChange={e => setDraft(e.target.value)}
        onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }}
        onBlur={() => {
          if (draft && Number.isFinite(value) && value !== amount) change(value);
          setDraft(null);
        }} />
      <button aria-label={"Increase " + item.name} disabled={amount >= max} onClick={() => change(amount + 1)}>
        <Plus size={17} />
      </button>
    </div>
  );
}

function Reader({ guide, data, progress, save, preferXbox = false, showAwards = false }: Props & { data: GuideData }) {
  const story = data.entries.filter(e => e.section === "story");
  const next = story.find(e => !complete(e, progress));
  const [xbox, setXbox] = useState(preferXbox);
  const entries = useMemo(() => xbox ? xboxEntries(data) : data.entries, [xbox, data]);
  const [section, setSection] = useState<Section>(showAwards ? "trophy" : "story");
  const [filter, setFilter] = useState(showAwards ? "" : next?.filter || story[0].filter);
  const [opened, setOpened] = useState(showAwards ? "" : next?.id || "");
  const [query, setQuery] = useState("");
  const [safe, setSafe] = useState(true);
  const [pending, setPending] = useState(false);
  const [shown, setShown] = useState<Record<string, number>>({});
  const [limit, setLimit] = useState(36);
  const [atlas, setAtlas] = useState<Atlas>();
  const [failed, setFailed] = useState(false);
  const [pin, setPin] = useState<Entry>();
  const [mapKey, setMapKey] = useState(0);
  const [notice, setNotice] = useState("");
  const content = useRef<HTMLDivElement>(null);
  const term = searchable(query);
  const needsMap = section === "locations" || !!term;
  useEffect(() => {
    if (!needsMap || atlas || failed) return;
    const controller = new AbortController();
    getAtlas(guide, data, controller.signal)
      .then(a => { if (!controller.signal.aborted) setAtlas(a); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [guide, data, needsMap, atlas, failed]);
  const all = useMemo(() => atlas ? [...entries, ...atlas.pins] : entries, [atlas, entries]);
  const group = section === "locations" ? atlas?.pins || [] : entries.filter(e => e.section === section);
  const finished = group.filter(e => complete(e, progress)).length;
  const filters = section === "locations" ? data.categories.map(c => c.name) : [...new Set(group.map(e => e.filter))];
  const hidden = (e: Entry) => !!(safe && !shown[e.id] && !complete(e, progress) && locked(e, next));
  const words = term.split(" ");
  const rows = (term ? all : group).filter(e => {
    if (pending && complete(e, progress)) return false;
    return term ? matches(e, words, hidden(e), safe) : !filter || e.filter === filter;
  });
  const selected = pin && rows.includes(pin) ? pin : undefined;
  const score = xbox && section === "trophy" ?
    group.reduce((sum, e) => sum + (complete(e, progress) ? e.score || 0 : 0), 0) : 0;
  const showTrophies = section === "trophy" && !xbox && !term;
  const headingText = xbox && section === "trophy" ? "Xbox achievements" : sections.find(([key]) => key === section)![2];

  function go(to: Section, by?: string, item?: Entry) {
    setQuery("");
    setSection(to);
    setLimit(36);
    setPin(to === "locations" ? item : undefined);
    setMapKey(n => n + 1);
    setFilter(by ?? (to === "story" ? next?.filter || story[0].filter :
      to === "locations" ? data.categories[0].name : ""));
    setOpened(to === "story" ? item?.id || (by && by !== next?.filter ? "" : next?.id || "") : "");
    if (item) setPending(false);
    if (item || by !== undefined) requestAnimationFrame(() => {
      const target = item && to === "story" ? document.getElementById("gg-" + item.key) : content.current;
      target?.scrollIntoView({ block: item && to === "story" ? "nearest" : "start" });
    });
  }

  function change(item: Entry, value: number) {
    if (!save({ [item.key]: value })) { setNotice("Couldn’t save. Reopen the guide and try again."); return; }
    setNotice("");
    if (item.section === "story" && value && !term) {
      const after = story.find(e => e.n! > item.n! && !complete(e, progress));
      if (after) {
        setFilter(after.filter);
        setOpened(after.id);
        setLimit(36);
        requestAnimationFrame(() => {
          const row = document.getElementById("gg-" + after.key);
          row?.querySelector("button")?.focus({ preventScroll: true });
          row?.scrollIntoView({ block: "nearest" });
        });
      }
    }
  }

  function details(item: Entry, onMap = false) {
    const done = complete(item, progress);
    if (hidden(item)) return <button className="text-button" onClick={() => setShown({ ...shown, [item.id]: 1 })}>
      <Eye size={16} /> Reveal this entry</button>;
    const steps = item.steps || [];
    const count = safe ? shown[item.id] || 1 : steps.length;
    const goal = item.section === "goals";
    return <>
      {(item.zone || item.who || item.info) && <p className="gg-info">{[item.who, item.zone, item.info].filter(Boolean).join(" · ")}</p>}
      {!!steps.length && <ol>{steps.slice(0, count).map((text, i) => <li key={i}>{text}</li>)}</ol>}
      {steps.length > count && <button className="text-button" onClick={() => setShown({ ...shown, [item.id]: count + 1 })}>
        <Eye size={17} /> Reveal step {count + 1} of {steps.length}</button>}
      {item.hint && <p>{item.hint}</p>}
      {item.id === "finish" ?
        <button className="text-button" onClick={() => go("story", story.at(-1)!.filter, story.at(-1))}>Open finale</button>
        : goal ? <Counter item={item} amount={progress[item.key] || 0} change={v => change(item, v)} /> :
        <button className={"button " + (done ? "secondary" : "primary")} onClick={() => change(item, done ? 0 : 1)}>
          {done ? <RotateCcw size={16} /> : <Check size={17} />}
          {done ? "Undo" : item.section === "locations" ? "Mark found" : item.section === "trophy" ? "Mark earned" : "Mark complete"}
        </button>}
      <div className="gg-tools">
        {!onMap && item.section === "locations" &&
          <button onClick={() => go("locations", item.filter, item)}><MapPin size={16} />Locate in Scene</button>}
        {goal && item.area && <button onClick={() => {
          setPending(false);
          go("locations", data.categories.find(c => c.key === item.area)?.name);
        }}>View locations</button>}
        <Source url={item.url}>{goal ? "Detailed guide" : item.section === "locations" ? "Detailed map" :
          item.section === "trophy" ? (xbox ? "Xbox reference" : "Trophy reference") : "PowerPyx walkthrough"}</Source>
        <Source url={item.second}>VGC guide</Source>
        {item.n && item.n >= 90 && <Source url={data.links.story}>Ending paths</Source>}
        {item.id === "stunts" && <><Source url={data.links[42]}>Bridges</Source>
          <Source url={data.links[43]}>Knife flights</Source><Source url={data.links[44]}>Base jumps</Source></>}
        {item.ref === "23" && <Source url={data.links[24]}>Book swaps</Source>}
      </div>
    </>;
  }

  return <div className="gg-body">
    <div className="gg-cover" style={{ backgroundImage: "url(/guides/" + guide.id + "/skyline.png)" }}>
      <span className="gg-kicker">Unofficial guide</span>
      <h2>{guide.name}</h2>
      <span>PS5 · Xbox Series X|S</span>
    </div>
    <div className="gg-layout">
      <aside>
        <label className="gg-search">
          <Search size={18} />
          <input aria-label="Search the whole guide" placeholder="Search this guide" type="search" value={query}
            onChange={e => { setQuery(e.target.value); setLimit(36); setOpened(""); setPin(undefined); }} />
          {!!query && <button aria-label="Clear search" onClick={() => setQuery("")}><X size={18} /></button>}
        </label>
        <nav aria-label="Guide sections">
          {sections.map(([key, label, , Icon]) => <button key={key} aria-pressed={!term && section === key}
            onClick={() => go(key)}><Icon size={19} />{label}</button>)}
        </nav>
        <div className="gg-options">
          <label>Hide spoilers<input type="checkbox" checked={safe} onChange={e => {
            setSafe(e.target.checked); setShown({});
          }} /></label>
          <label>Hide finished<input type="checkbox" checked={pending} onChange={e => {
            setPending(e.target.checked); setLimit(36);
          }} /></label>
        </div>
        <details className="gg-help"><summary>Quick tips <ChevronDown size={16} /></summary>
          {data.tips.map(tip => <details key={tip.name}><summary>{tip.name}</summary>
            <p>{tip.hint}</p><Source url={tip.url}>Read on VGC</Source></details>)}
        </details>
      </aside>
      <div ref={content} className="gg-results">
        <div className="gg-heading" aria-live="polite">
          {!term && <div className="gg-dial" style={{ background: "conic-gradient(var(--accent) " +
            (finished * 100 / (group.length || 1)) + "%, var(--border) 0)" }}>
            <b>{group.length > 999 ? finished : finished + "/" + group.length}</b>
          </div>}
          <div><h3>{term ? "Search results" : headingText}</h3>
            <small>{term ? rows.length.toLocaleString("en-GB") + " matches across the guide" :
              section === "story" ? "Five chapters · " + (story.length - finished) + " missions left" :
              section === "goals" ? "Requirements met · Check totals in the game’s stats" :
              section === "locations" ? group.length.toLocaleString("en-GB") + " community pins · " + finished + " found" :
              section === "trophy" ? (xbox ? score + " / 1,000G · Tracked manually" : "PlayStation trophies · Tracked manually") : "Optional missions and preparation tasks"}</small>
          </div>
        </div>
        {section === "trophy" && !term && <div role="group" aria-label="Awards platform" className="gg-console">
          {["PS5", "Xbox"].map(platform => <button key={platform} aria-pressed={xbox === (platform === "Xbox")}
            onClick={() => { setXbox(platform === "Xbox"); go("trophy"); }}>{platform}</button>)}
        </div>}
        {!term && <SelectControl value={filter} aria-label={"Filter " + headingText} onChange={e => go(section, e.target.value)}>
          <option value="">{showTrophies ? "All trophies" : "All entries"}</option>
          {filters.map(label => {
            if (!showTrophies) return <option key={label} value={label}>{label}</option>;
            const grade = group.filter(e => e.filter === label);
            return <option key={label} value={label}>{label} · {grade.filter(e => complete(e, progress)).length}/{grade.length} earned</option>;
          })}
        </SelectControl>}
        {showTrophies && <details className="gg-help gg-playstation">
          <summary>Compare with PlayStation <ChevronDown size={16} /></summary>
          <p>On your PS5, open your profile picture, choose Trophies and select {guide.name}.
            Mark the trophies you’ve earned here. Scene saves these ticks to your Scene account.
            It doesn’t read your PSN account.</p>
          <Source url="https://www.playstation.com/en-gb/support/games/how-to-earn-trophies-on-playstation--consoles/">
            PlayStation trophy and sync help
          </Source>
        </details>}
        {needsMap && !atlas && (failed ?
          <p role="alert">Locations couldn’t load. <button className="text-button" onClick={() => setFailed(false)}>Retry</button></p>
          : <p role="status">Loading map locations…</p>)}
        {!term && section === "locations" && atlas && rows.length > 0 && <>
          <GuideMap key={mapKey} rows={rows} land={atlas.land} progress={progress} selected={selected} onSelect={setPin} />
          {selected && <div className="gg-item gg-picked"><div className="gg-details">
            <strong>{selected.name}</strong>{details(selected, true)}
          </div></div>}
        </>}
        {rows.slice(0, limit).map(item => {
          const done = complete(item, progress);
          const open = item.id === opened;
          const goal = item.section === "goals";
          const money = item.id.startsWith("fenced-") ? "$" : "";
          const amount = progress[item.key] || 0;
          const meta = goal ? money + amount.toLocaleString("en-GB") + " / " + money + item.target!.toLocaleString("en-GB") :
            item.section === "locations" ? [item.filter, item.zone].filter(Boolean).join(" · ") :
              item.section === "side" && !hidden(item) ? item.filter + " · " + item.group :
                item.section === "trophy" ? item.filter + (xbox ? " achievement" : " trophy") : item.filter;
          return <article key={item.id} id={"gg-" + (goal ? item.id : item.key)}
              className={"gg-item" + (done ? " is-done" : item === next ? " is-next" : "")}>
            <button className="gg-line" aria-expanded={open} onClick={() => setOpened(open ? "" : item.id)}>
              <span className="gg-icon">{done ? <Check size={19} /> : item.n ? String(item.n).padStart(2,"0") :
                goal ? <Star size={18} /> : item.section === "side" ? <Layers size={18} /> :
                  item.section === "trophy" ? <Trophy size={18} /> : <MapPin size={18} />}</span>
              <span><small>{done ? "Done · " : item === next ? "Up next · " : ""}{meta}</small>
                <strong>{heading(item, hidden(item))}</strong>
                {goal && <progress aria-label={item.name} max={item.target} value={Math.min(amount, item.target!)} />}</span>
              <ChevronDown size={18} />
            </button>
            {open && <div className="gg-details">{details(item)}</div>}
          </article>;
        })}
        {rows.length > limit && <button className="button secondary" onClick={() => setLimit(limit + 40)}>
          Show more · {(rows.length - limit).toLocaleString("en-GB")} remaining
        </button>}
        {!rows.length && (!needsMap || atlas) && <p>No matching entries.{" "}
          <button className="text-button" onClick={() => { setPending(false); go(section, ""); }}>Show all</button></p>}
        {notice && <p role="alert">{notice}</p>}
        <p className="gg-note">Track progress manually. Story missions can be played in different orders.
          Map pins and completion totals are counted separately. External guides may contain spoilers.</p>
      </div>
    </div>
    <footer className="gg-footer">
      <details><summary>Sources &amp; credits <ChevronDown size={17} /></summary>
        <div className="gg-tools">
          <Source url={data.links[13]}>PowerPyx</Source><Source url={data.links.vgc}>VGC</Source>
          <Source url={data.links.side}>Side missions</Source><Source url={data.links.complete}>HeistVI</Source>
          <Source url={data.links.ign}>IGN wiki</Source>
          <Source url={data.links.xbox}>Xbox achievements</Source><Source url={data.links.scores}>Gamerscore values</Source>
        </div>
        <p>Scene walkthrough notes link to detailed guides. Billy’s two optional jobs appear with side content.
          This independent guide is unaffiliated with the publishers and platform holders.</p>
        <p>Story index and goals adapted from <Source url="https://github.com/shipmindlabs/gta6-companion">Shipmind Labs</Source>.
          Trophy guidance adapted from <Source url="https://github.com/tacinbau/gta6-trophy-guide-01">tacinbau</Source>.
          Map data © 2026 <Source url="https://github.com/fbritoferreira/gta6">fbritoferreira and contributors</Source>
          {" · "}<Source url="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Source>.
          Scene reformatted pins, rounded coastlines and changed the map rendering and filters.</p>
        <details><summary>Open-source notices</summary><pre>{data.credits}</pre></details>
      </details>
      <ProgressTools guide={guide} progress={progress} save={save} data={data} atlas={atlas}
        resetView={values => {
          const first = story.find(e => !complete(e, values));
          setSafe(true); setShown({}); setPending(false); setNotice("");
          go("story", first?.filter || story[0].filter, first);
          setOpened(first?.id || "");
        }} />
    </footer>
  </div>;
}

function ProgressTools({ guide, progress, save, data, atlas, resetView }: Props & {
  data: GuideData; atlas?: Atlas; resetView: (next: GuideProgress) => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  const [confirm, setConfirm] = useState<{ values: GuideProgress; reset: boolean }>();
  const [message, setMessage] = useState("");
  const [reading, setReading] = useState(false);
  function download() {
    const json = JSON.stringify({ game: guide.preview, version: 3, progress });
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "Scene-" + guide.id + "-progress.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  async function load(f: File) {
    setMessage("");
    setReading(true);
    try {
      if (f.size > 2000000) throw Error();
      const raw = await f.text();
      const pins = raw.includes('"pin-') ? (atlas ?? await getAtlas(guide, data)).pins : [];
      const values = readProgress(guide, [...data.entries, ...xboxEntries(data).filter(e => e.section === "trophy"), ...pins], raw);
      setConfirm({ values, reset: false });
    } catch {
      setMessage("Couldn’t read this progress file. Check the game and your connection. Existing progress is unchanged.");
    } finally { setReading(false); }
  }
  return <>
    <div className="gg-tools">
      <button onClick={download}>Export progress</button>
      <button disabled={reading || !!confirm} onClick={() => file.current?.click()}>{reading ? "Reading…" : "Import progress"}</button>
      <input hidden type="file" ref={file} accept="application/json,.json" onChange={e => {
        const chosen = e.target.files?.[0];
        if (chosen) void load(chosen);
        e.target.value = "";
      }} />
      <button disabled={reading || !!confirm} onClick={() => {
        setMessage(""); setConfirm({ values: {}, reset: true });
      }}>Reset progress</button>
    </div>
    {confirm && <div className="gg-confirm" role="alert">
      <p>{confirm.reset ? "Clear" : "Replace"} this guide’s progress across your Scene account?
        Your game status will stay the same.</p>
      <div className="gg-tools">
        <button onClick={() => setConfirm(undefined)}>Cancel</button>
        <button onClick={() => {
          if (save(confirm.values, true)) {
            setMessage(confirm.reset ? "Progress cleared." : "Progress imported.");
            resetView(confirm.values);
            setConfirm(undefined);
          } else setMessage("Couldn’t update your account. Please try again.");
        }}>{confirm.reset ? "Clear progress" : "Replace progress"}</button>
      </div>
    </div>}
    {message && <p role="status">{message}</p>}
  </>;
}
