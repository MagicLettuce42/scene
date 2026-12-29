"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, ChevronDown, CircleCheck, FileSpreadsheet, FileUp, Film,
  LoaderCircle, LockKeyhole, Search, X } from "lucide-react";
import { sameTitle, type Title } from "../../lib/catalogue";
import { titleKey } from "../../lib/library-state";
import type { ReactNode } from "react";
import type { LibraryEntry } from "../../lib/library-state";
import {
  importMaxBytes, importPageSize, matchExport, readExport, reviewImport,
  type Destination, type ExportList, type ExportRow, type Match,
} from "../../lib/library-import";

export type Lookup = (row: ExportRow, signal: AbortSignal) => Promise<Title[]>;
type Props = {
  entries: LibraryEntry[];
  lookup: Lookup;
  save: (titles: Title[], field: Destination) => Promise<void>;
  waiting?: boolean;
  retry?: () => void;
  importedView?: (keys: Set<string>, back: () => void) => ReactNode;
  samples?: { name: string; text: string; label: string }[];
};
type List = ExportList & { name: string };
const count = (n: number) => n + (n === 1 ? " title" : " titles");
const year = (row: Pick<ExportRow, "year" | "kind">) => (row.kind === "movie" ? "Film" : "Series") + " · " + (row.year || "Year unknown");

function Cover({ title }: { title?: Title }) {
  const [failed, fail] = useState(false);
  return <span className="imp-cover">
    {title?.poster && !failed
      // eslint-disable-next-line @next/next/no-img-element -- Covers use the catalogue's existing provider URLs.
      ? <img src={title.poster} alt="" referrerPolicy="no-referrer" loading="lazy" onError={() => fail(true)} />
      : <Film size={18} aria-hidden="true" />}
  </span>;
}

function ChooseMatch({ match, lookup, choose }: { match: Match; lookup: Lookup; choose: (t: Title) => void }) {
  const [query, edit] = useState(match.row.name.slice(0, 100));
  const [options, show] = useState(match.options);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(!!match.failed);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  async function search() {
    if (!query.trim() || busy) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError(false);
    try {
      const titles = await lookup({ name: query.trim(), kind: match.row.kind, year: null }, controller.signal);
      if (!controller.signal.aborted) show(titles.filter(t => t.kind === match.row.kind));
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  return <div className="imp-alternatives">
    <p>From your file · {match.row.name} · {year(match.row)}</p>
    <form onSubmit={e => { e.preventDefault(); void search(); }}>
      <input aria-label="Search for a different title" value={query} maxLength={100}
        onChange={e => edit(e.target.value)} />
      <button type="submit" aria-label="Search again" disabled={busy || !query.trim()}>
        {busy ? <LoaderCircle className="spin" /> : <Search size={19} />}
      </button>
    </form>
    {error ? <p role="alert">Search failed. Try again.</p> :
      !busy && !options.length && <p>No results. Try another spelling.</p>}
    {!busy && options.map(t => <button key={t.id} className="imp-candidate" onClick={() => choose(t)}>
      <Cover title={t} /><span><strong>{t.name}</strong><small>{year(t)}</small>
      {t.summary && <small className="imp-synopsis">{t.summary}</small>}</span>
      {match.choice && sameTitle(t, match.choice) ? <Check size={18} /> : <ArrowRight size={18} />}
    </button>)}
  </div>;
}

export default function ImportPanel({ entries, lookup, save, waiting, retry, samples, importedView }: Props) {
  const [list, setList] = useState<List>();
  const [field, setField] = useState<Destination>("saved");
  const [matches, setMatches] = useState<Match[]>();
  const [open, expand] = useState(-1);
  const [offset, startAt] = useState(0);
  const [added, setAdded] = useState(0);
  const [done, finish] = useState(false);
  const [viewing, setViewing] = useState(false);
  const [imported, setImported] = useState(new Set<string>());
  const [unmatched, setUnmatched] = useState<ExportRow[]>([]);
  const [busy, setBusy] = useState<"reading" | "matching" | "saving" | "">("");
  const [processed, progress] = useState(0);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const pageEnd = Math.min(offset + importPageSize, list?.rows.length || 0);
  const more = !!list && pageEnd < list.rows.length;
  const { rows, selected, remaining, additions } = reviewImport(matches || [], entries, field);
  const destination = field === "saved" ? "Watchlist" : "Watched";
  const goTop = () => requestAnimationFrame(() => {
    top.current?.focus({ preventScroll: true });
    top.current?.scrollIntoView({ block: "start" });
  });
  function reset() {
    request.current?.abort();
    setList(undefined); setMatches(undefined); expand(-1); setAdded(0);
    setImported(new Set()); setViewing(false); setUnmatched([]);
    startAt(0); setBusy(""); setError(""); finish(false); goTop();
  }
  async function openFile(file: File | { name: string; text: string }) {
    setBusy("reading"); setError("");
    try {
      if ("size" in file && file.size > importMaxBytes) throw Error("Choose a CSV up to 5 MB.");
      const text = typeof file.text === "string" ? file.text : await file.text();
      const data = readExport(file.name, text);
      setList({ ...data, name: file.name }); setField(data.destination); goTop();
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(""); }
  }
  async function find() {
    if (!list || busy) return;
    const page = list.rows.slice(offset, pageEnd);
    const controller = new AbortController();
    request.current = controller;
    setBusy("matching"); progress(0); setError("");
    let next = 0, complete = 0;
    const candidate: Match[] = [];
    async function worker() {
      while (next < page.length && !controller.signal.aborted) {
        const i = next++, row = page[i];
        try {
          const results = await lookup(row, controller.signal);
          candidate[i] = matchExport(row, results, entries);
        } catch {
          candidate[i] = { row, options: [], selected: false, failed: true };
        }
        if (!controller.signal.aborted) progress(++complete);
      }
    }
    await Promise.all([worker(), worker(), worker()]);
    if (controller.signal.aborted) return;
    const review = reviewImport(candidate, entries, field);
    setMatches(candidate.map((match, i) => ({ ...match, selected: review.rows[i].checked })));
    setBusy(""); goTop();
  }
  function change(i: number, patch: Partial<Match>) {
    setError("");
    setMatches(old => old?.map((item, n) => n === i ? { ...item, ...patch } : item));
  }
  function nextPage() {
    startAt(pageEnd); expand(-1); setMatches(undefined); setError(""); goTop();
  }
  function finishBatch() {
    setUnmatched(old => [...old, ...rows.filter(row => !row.choice).map(row => row.row)]);
    finish(true); goTop();
  }
  async function confirm() {
    if (busy || !selected.length || waiting || additions > remaining) return;
    setError(""); setBusy("saving");
    try {
      await save(selected, field);
      setAdded(n => n + selected.length);
      const keys = rows.filter(row => row.checked && row.choice)
        .map(row => "screen:" + titleKey(row.current?.title ?? row.choice!));
      setImported(old => new Set([...old, ...keys]));
      finishBatch();
    } catch (err) { setError((err as Error).message || "Check your connection and review again."); }
    finally { setBusy(""); }
  }
  const ambiguous = rows.filter(r => !r.choice).length;
  const existing = rows.filter(r => r.current).length;
  const skipped = list && [
    list.duplicates && (list.duplicates === 1 ? "1 duplicate" : list.duplicates + " duplicates"),
    list.skipped && (list.skipped + " unsupported or incomplete " + (list.skipped === 1 ? "row" : "rows")),
  ].filter(Boolean).join(" and ");
  return <div className="imp" ref={top} tabIndex={-1}>
    <div className="imp-steps" aria-label="Import progress">
      {["Choose CSV", "Review", "Finish"].map((s, n) => {
        const step = done ? 2 : matches ? 1 : 0;
        return <span key={s} aria-current={n === step ? "step" : undefined} data-reached={n <= step}>
          <b>{n < step ? <Check size={14} /> : n + 1}</b>{s}</span>;
      })}
    </div>
    {viewing && importedView ? importedView(imported, () => setViewing(false)) : !list ? <>
      <div className="imp-hero">
        <span className="imp-symbol"><FileUp size={25} /></span>
        <h3>Bring your titles to Scene</h3>
        <p>Choose a CSV from Letterboxd or IMDb. You’ll review the matches before anything is saved.</p>
        <input ref={input} hidden type="file" aria-label="Import CSV" accept=".csv,text/csv"
          onChange={e => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void openFile(file);
          }} />
        <button className="imp-primary" disabled={!!busy} onClick={() => input.current?.click()}>
          <FileSpreadsheet size={18} />{busy ? "Reading…" : "Choose CSV file"}
        </button>
        <small>One file at a time · Up to 5 MB</small>
      </div>
      {samples && <div className="imp-examples">
        {samples.map(s => <button key={s.label} onClick={() => void openFile(s)}>{s.label}</button>)}
      </div>}
      <div className="imp-guide">
        <h4>Supported exports</h4>
        <div><i className="imp-dots" aria-hidden="true" /><p><strong>Letterboxd</strong>
          Unzip your export and choose watchlist.csv, watched.csv or diary.csv.</p></div>
        <div><i className="imp-imdb" aria-hidden="true">IMDb</i><p><strong>IMDb</strong>
          Choose your watchlist or ratings CSV. Films and TV series are supported.</p></div>
      </div>
      <p className="imp-privacy"><LockKeyhole size={16} />{samples ? "Offline preview. Matches use a small sample catalogue and changes stay in this preview." :
        "Your file stays on this device. Matching sends only title searches and identifiers to Scene."}</p>
    </> : done ? <div className="imp-hero" role="status">
      <span className="imp-symbol"><CircleCheck size={26} /></span>
      <h3>{count(added)} imported</h3>
      <p>{samples ? "Sample library updated." : destination + " updated."} Your notes, progress and weekly activity are unchanged.</p>
      {importedView && imported.size > 0 && <button className="imp-primary" onClick={() => { setViewing(true); goTop(); }}>
        View imported titles <ArrowRight size={17}/></button>}
      {!more && unmatched.length > 0 && <button onClick={() => {
        setList({ ...list, rows: unmatched, duplicates: 0, skipped: 0 });
        setUnmatched([]); setMatches(undefined); expand(-1); startAt(0); finish(false); goTop();
      }}>Review {unmatched.length} unmatched {unmatched.length === 1 ? "title" : "titles"}</button>}
      {more && <button className="imp-primary" onClick={() => { finish(false); nextPage(); }}>
        Continue with next titles <ArrowRight size={17} /></button>}
      <button className={more ? "" : "imp-primary"} onClick={reset}>{more ? "Finish here" : "Import another file"}</button>
    </div> : <>
      <div className="imp-file">
        <FileSpreadsheet size={22}/><span><strong>{list.name}</strong>
        <small>{list.source} · {count(list.rows.length)}</small></span>
        <button aria-label="Close import" disabled={!!busy} onClick={reset}><X size={18} /></button>
      </div>
      {skipped && <p className="imp-note">Skipped {skipped}.</p>}
      {list.rows.length > importPageSize &&
        <p>Titles {offset + 1}–{pageEnd} of {list.rows.length} · {added} imported</p>}
      {!matches ? <>
        <h3>How should these appear?</h3>
        <div className="imp-dest">
          {(["saved", "watched"] as const).map(value =>
            <button key={value} disabled={!!busy} aria-pressed={field === value} onClick={() => setField(value)}>
              {value === "saved" ? "Watchlist" : "Watched"}
            </button>)}
        </div>
        <p>{field === "saved" ? "Save these titles for later." : "Mark these titles as watched without adding to this week’s activity or goals."}
          {" "}Ratings, reviews and dates stay in your export.</p>
        <div className="imp-extract">{list.rows.slice(offset, offset + 3).map((row, i) =>
          <div key={i}><strong>{row.name}</strong><small>{row.year || "—"}</small></div>)}
          {pageEnd - offset > 3 && <small>+ {pageEnd - offset - 3} more in this batch</small>}
        </div>
        {busy === "matching" ? <div role="status" className="imp-progress">
          <p>Checking {processed} of {pageEnd - offset} titles…</p><progress value={processed} max={pageEnd - offset} />
          <button onClick={() => { request.current?.abort(); setBusy(""); }}>Cancel search</button>
        </div> : <button className="imp-primary" onClick={find}>
          {samples ? "Find sample matches" : "Find matches"}<ArrowRight size={17} /></button>}
        {more && !busy && <button className="imp-text" onClick={nextPage}>Skip this batch</button>}
      </> : <>
        <h3>Review for {destination}</h3>
        <p role="status">{selected.length} of {rows.length} selected{ambiguous > 0 && " · " + ambiguous + " to match"}
          {existing > 0 && " · " + existing + " in Scene"}</p>
        <p className="imp-note">{existing > 0 && "Existing titles start unchecked. "}Tap a title to check the year or choose a different match.</p>
        <fieldset disabled={busy === "saving"} className="imp-list">
          <legend className="sr-only">Review titles</legend>
          {rows.map((m, i) => {
            const title = m.choice;
            const label = title?.name || m.row.name;
            const status = m.blocked || (!title ? (m.failed ? "Retry search" : "Choose match") :
              m.current ? "In Scene · keep notes and progress" :
              title.name !== m.row.name || (m.row.year && title.year !== m.row.year)
                ? "From " + m.row.name + " " + (m.row.year || "") : "");
            return <div className="imp-row" key={i}>
              <div className="imp-line">
                <button className="imp-details" aria-expanded={open === i} onClick={() => expand(open === i ? -1 : i)}>
                  <Cover key={title?.id} title={title} />
                  <span><strong>{label}</strong><small>{year(title || m.row)}</small>
                  {status && <small className={title ? "" : "imp-alert"}>{status}</small>}</span>
                  <ChevronDown size={17} />
                </button>
                <label className="imp-check">
                  <input type="checkbox" aria-label={"Include " + label}
                    disabled={!title || !!m.blocked} checked={m.checked}
                    onChange={e => change(i, { selected: e.target.checked, allowExisting: !!m.current })}/>
                  <span><Check size={15} strokeWidth={3} /></span>
                </label>
              </div>
              {open === i && <ChooseMatch match={m} lookup={lookup} choose={choice => {
                const taken = rows.some((other, index) => index !== i && other.checked &&
                  other.choice && sameTitle(other.choice, choice));
                change(i, { choice, selected: !taken, allowExisting: false, failed: false }); expand(-1);
              }} />}
            </div>;
          })}
        </fieldset>
        {waiting && <p>Waiting for your library to sync. <button onClick={retry}>Retry sync</button></p>}
        {additions > remaining && <p role="alert">Space for {count(remaining)}. Select fewer new titles.</p>}
        <button className="imp-primary" disabled={!!busy || waiting || !selected.length || additions > remaining} onClick={confirm}>
          {busy === "saving" ? "Saving…" : "Import " + count(selected.length)} <ArrowRight size={17} /></button>
        <div className="imp-examples">
          <button disabled={!!busy} onClick={() => { setMatches(undefined); expand(-1); setError(""); goTop(); }}>Back</button>
          {more && <button disabled={!!busy} onClick={nextPage}>Skip batch</button>}
          {!more && added > 0 && !selected.length &&
            <button disabled={!!busy} onClick={finishBatch}>Return to import summary</button>}
        </div>
      </>}
    </>}
    {error && <p role="alert" className="imp-error">{error}</p>}
  </div>;
}
