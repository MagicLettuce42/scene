"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, CircleCheck, CircleHelp, Film, Gamepad2, ImagePlus, LoaderCircle,
  LockKeyhole, Monitor, ScanLine, Search, SearchX, X } from "lucide-react";
import { artworkIndex, compareFrames, readFrame, type FrameResult } from "../../lib/screenshot-match";
import { artwork, builtIn, compareResults, format, metadata, samples, searchByName, type Item } from "../../lib/screenshot-catalogue";
import { onSessionBoundaryChange } from "../../lib/auth/session-boundary";

type Scan = {
  src?: string;
  grid?: Uint8Array;
  sample?: string;
  error?: string;
  reference?: FrameResult;
  items?: Item[];
  hints?: string[];
  notice?: string;
};
type Props = { gaming: boolean; actions: (item: Item) => ReactNode; close: () => void };
const icons = [Film, Monitor, Gamepad2];

export default function ScreenshotFinder({ gaming, actions, close }: Props) {
  const [scan, setScan] = useState<Scan>({});
  const [busy, setBusy] = useState("");
  const [query, setQuery] = useState("");
  const [selected, select] = useState(0);
  const [compare, toggleCompare] = useState(false);
  const [dragging, drag] = useState(false);
  const task = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const match = scan.items?.[selected];
  const poster = match && artwork(match);
  const reference = match && scan.reference?.id === match.id ? scan.reference : null;
  const frame = reference?.src || poster;
  const exact = reference?.level === "close";

  function reset() {
    task.current?.abort();
    setBusy(""); setScan({}); setQuery(""); select(0); toggleCompare(false);
    heading.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    const off = onSessionBoundaryChange(reset);
    return () => { off(); task.current?.abort(); };
  }, []);
  function start(status: string) {
    task.current?.abort();
    const controller = new AbortController();
    task.current = controller;
    select(0); toggleCompare(false); setBusy(status);
    return controller;
  }

  async function check(image: File | string, sample?: string) {
    const { signal } = start("Checking artwork…");
    const entry = heading.current?.closest(".ss-entry");
    if (entry && entry.getBoundingClientRect().top < 60) entry.scrollIntoView({ block: "start" });
    setQuery(""); setScan({ sample });
    let src: string | undefined;
    try {
      const capture = await readFrame(image);
      if (signal.aborted) return;
      src = capture.src;
      setScan({ src, sample });
      const [index] = await Promise.all([artworkIndex().catch(() => []),
        new Promise(resolve => setTimeout(resolve, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 650))]);
      if (signal.aborted) return;
      const reference = compareFrames(capture.grid, index);
      const item = reference && builtIn(reference.id, gaming);
      if (item) {
        setScan({ src, grid: capture.grid, sample, reference, items: [item] });
        return;
      }
      setBusy("Reading on this device…");
      const { readScreenshot } = await import("../../lib/screenshot-reader");
      const { choices, failed } = await readScreenshot(src, signal);
      if (signal.aborted) return;
      setQuery(choices[0] || "");
      setScan({ src, grid: capture.grid, hints: choices, notice: failed ? "The image reader couldn’t load. Enter a title to keep searching." : "" });
    } catch (error) {
      if (!signal.aborted) setScan(src ? { src, hints: [], notice: "Couldn’t read a title. Try a closer crop or type a name." }
        : { error: error instanceof Error ? error.message : "Try a different screenshot." });
    } finally {
      if (!signal.aborted) setBusy("");
    }
  }

  async function search() {
    if (busy || query.trim().length < 2) return;
    const controller = start("Searching Scene…");
    const timer = setTimeout(() => {
      controller.abort(); setBusy(""); setScan({ ...scan, notice: "Search timed out. Try again." });
    }, 20000);
    try {
      const result = await searchByName(query, gaming, controller.signal);
      if (controller.signal.aborted) return;
      setBusy("Comparing catalogue images…");
      const reference = scan.grid ? await compareResults(scan.grid, result.items, controller.signal).catch(() => null) : null;
      if (controller.signal.aborted) return;
      if (reference) select(Math.max(0, result.items.findIndex(t => t.id === reference.id)));
      setScan({ ...scan, ...result, reference });
    } catch {
      if (!controller.signal.aborted) setScan({ ...scan, notice: "Search is unavailable. Check your connection and try again." });
    } finally {
      clearTimeout(timer);
      if (!controller.signal.aborted) setBusy("");
    }
  }
  function edit() {
    setScan({ src: scan.src, grid: scan.grid, hints: scan.hints ?? [] });
    select(0); toggleCompare(false);
  }
  const pick = () => input.current?.click();
  const name = scan.sample ? scan.sample + " sample" : "Your screenshot";
  return <section className="ss-finder" aria-label="Search by screenshot" tabIndex={0}
    onDragOver={e => { e.preventDefault(); drag(true); }}
    onDragLeave={e => { if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) drag(false); }}
    onDrop={e => { e.preventDefault(); drag(false); const file = e.dataTransfer.files[0]; if (file) void check(file); }}
    onPaste={e => { const file = e.clipboardData.files[0]; if (file) { e.preventDefault(); void check(file); } }}>
    <input ref={input} hidden type="file" accept="image/jpeg,image/png,image/webp" aria-label="Select screenshot"
      onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void check(file); }}/>
    <div className="ss-heading">
      <h2 ref={heading} tabIndex={-1}><ScanLine aria-hidden="true"/>Search by screenshot</h2>
      <button type="button" aria-label="Close screenshot search" onClick={close}><X size={20}/></button>
    </div>
    <div className="ss-layout">
      <div className="ss-capture" data-busy={!!busy} data-local="true">
        {scan.src ? <>
          {/* eslint-disable-next-line @next/next/no-img-element -- Local canvas copy or catalogue comparison. */}
          <img src={compare && frame ? frame : scan.src} alt={compare ? "Reference artwork" : name}/>
          <div aria-hidden="true" className="ss-reticle"><i/><i/><i/><i/></div>
          <div className="ss-overlays">
            <span>{busy ? <><LoaderCircle className="spin" size={15}/> Scanning…</> : compare ? "Reference artwork" : name}</span>
            <button type="button" aria-label={busy ? "Cancel search" : "Clear screenshot"} onClick={reset}><X size={18}/></button>
          </div>
          {busy && <div className="ss-line" aria-hidden="true" />}
        </> : <button type="button" onClick={busy ? reset : pick}>
          {busy ? <><LoaderCircle size={29} className="spin"/>Cancel search</> : <><ImagePlus size={34}/>Choose a screenshot</>}
        </button>}
      </div>
      <div className="ss-result" aria-live="polite" aria-atomic="true">
        {busy ? <div className="ss-other"><ScanLine size={36}/><h3>{busy}</h3></div> :
        match ? <div className="ss-found" key={match.id}>
          <div className="ss-status">{exact ? <CircleCheck size={17}/> : <CircleHelp size={17}/>}
            {exact ? "Image matched" : reference ? "Possible match" : "Catalogue result"}
          </div>
          <div className="ss-title">
            {/* eslint-disable-next-line @next/next/no-img-element -- Catalogue artwork. */}
            {poster && <img src={poster} alt="" onError={e => { e.currentTarget.hidden = true; }}/>}
            <div><span>{format(match)}</span><h3>{match.name}</h3><p>{metadata(match)}</p>
              {frame && <button type="button" className="ss-compare" aria-pressed={compare} onClick={() => toggleCompare(!compare)}>
                {compare ? "Show screenshot" : reference?.src ? "Compare image" : "Compare cover"} <ChevronDown size={15}/></button>}
            </div>
          </div>
          <p className="ss-desc">{match.summary}</p>
          {scan.items && scan.items.length > 1 && <div className="ss-list" role="group" aria-label="Choose a result">
            {scan.items.map((item, i) => <button type="button" key={item.id} aria-pressed={i === selected}
              onClick={() => { select(i); toggleCompare(false); }}>
              {item.name} · {format(item)} {("kind" in item ? item.year : item.date?.slice(0,4)) || ""}
            </button>)}
          </div>}
          {"source" in match && match.source === "igdb" && <small>Game data from IGDB</small>}
          <div className="ss-actions">{actions(match)}</div>
          <button type="button" className="ss-edit" onClick={edit}>Search another title</button>
        </div> : scan.src ? <form className="ss-review" onSubmit={e => { e.preventDefault(); void search(); }}>
          <SearchX size={28}/>
          <h3>{scan.items ? "No results for that title" : scan.hints?.length ? "Check the title" : "No clear match"}</h3>
          <p>{scan.hints?.length ? "Check the suggestion before searching. Remove any private text." :
            "Try a closer crop with a visible title, or enter a name below."}</p>
          {(scan.hints?.length ?? 0) > 1 && <div className="ss-list">{scan.hints?.map(hint =>
            <button key={hint} type="button" aria-pressed={hint === query} onClick={() => setQuery(hint)}>{hint}</button>)}</div>}
          <input type="text" aria-label="Title to search" placeholder={gaming ? "Film, TV series or game" : "Film or TV series"}
            value={query} autoComplete="off" maxLength={100} onChange={e => setQuery(e.target.value)}/>
          <button type="submit" className="ss-primary" disabled={query.trim().length < 2}><Search size={17}/>Search catalogue</button>
        </form> : <div className="ss-other">{scan.error ? <><CircleHelp size={36}/><h3>Can’t read that image</h3><p role="alert">{scan.error}</p></>
          : <><ScanLine size={36}/><h3>What’s on screen?</h3>
            <p>Choose a poster, cover or frame with a visible title. Crop out menus and subtitles for a closer match.</p></>}</div>}
        {scan.notice && !busy && <p className="ss-notice">{scan.notice}</p>}
      </div>
      <div className="ss-samples">
        <h3>Try a sample</h3>
        <div role="group" aria-label="Sample screenshots">
          {samples.slice(0, gaming ? 3 : 2).map((item, i) => {
            const Icon = icons[i];
            return <button key={item.name} type="button" aria-pressed={scan.sample === item.name}
              onClick={() => void check(item.src, item.name)}>
              {/* eslint-disable-next-line @next/next/no-img-element -- Built-in artwork. */}
              <img src={item.src} alt="" />
              <span><Icon size={15}/>{item.name}</span>
              {scan.sample === item.name && <i><Check size={13} strokeWidth={3}/></i>}
            </button>;
          })}
        </div>
      </div>
      <div className="ss-input">
        <button type="button" onClick={pick}><ImagePlus size={19}/>{scan.src ? "Change image" : "Choose image"}</button>
        <small><span>Drop or paste here · </span>JPEG, PNG or WebP · 10 MB max</small>
      </div>
    </div>
    {dragging && <div className="ss-drop"><ImagePlus/>Drop an image to search</div>}
    <p className="ss-private"><LockKeyhole size={15}/><span>Images stay on this device. Only the text you confirm goes to catalogue search.</span></p>
  </section>;
}
