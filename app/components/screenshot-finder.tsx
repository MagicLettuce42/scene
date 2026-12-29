"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, CircleCheck, CircleHelp, Film, Gamepad2, ImagePlus, LoaderCircle, Library, TrendingUp,
  LockKeyhole, Monitor, ScanLine, Search, SearchX, X } from "lucide-react";
import { artworkIndex, compareFrames, readFrame, type FrameResult } from "../../lib/screenshot-match";
import { artwork, builtIn, popularCandidates, format, metadata, samples, searchByName, type Item } from "../../lib/screenshot-catalogue";
import { batchSize, compareResults, hasDetail, type StillsReview } from "../../lib/screenshot-compare";
import { onSessionBoundaryChange } from "../../lib/auth/session-boundary";

type Pool = "saved" | "popular";
type Scan = {
  src?: string;
  grid?: Uint8Array;
  sample?: string;
  error?: string;
  reference?: FrameResult;
  items?: Item[];
  choices?: Item[];
  hints?: string[];
  notice?: string;
  popularItems?: Item[];
  offsets?: Partial<Record<Pool, number>>;
  compared?: Pool;
  review?: { pool: Pool; group: Item[]; stills: StillsReview };
};
type Props = { library: Item[]; gaming: boolean; actions: (item: Item) => ReactNode; close: () => void };
const icons = [Film, Monitor, Gamepad2];

export default function ScreenshotFinder({ library, gaming, actions, close }: Props) {
  const [scan, setScan] = useState<Scan>({});
  const [busy, setBusy] = useState("");
  const [progress, report] = useState<{ finished: number; total: number } | null>(null);
  const [query, setQuery] = useState("");
  const [selected, select] = useState(0);
  const [compare, toggleCompare] = useState(false);
  const [dragging, drag] = useState(false);
  const task = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const resultPanel = useRef<HTMLDivElement>(null);
  const match = scan.items?.[selected];
  const poster = match && artwork(match);
  const reference = match && scan.reference?.id === match.id ? scan.reference : null;
  const frame = reference?.src || poster;
  const exact = reference?.level === "close";

  function reset() {
    task.current?.abort();
    report(null); setBusy(""); setScan({}); setQuery(""); select(0); toggleCompare(false);
    heading.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    const off = onSessionBoundaryChange(reset);
    return () => { off(); task.current?.abort(); };
  }, []);
  // On small screens, the form can shrink by several rows when the user
  // chooses a comparison. Keep the outcome clear of the fixed navigation.
  useEffect(() => {
    if (busy || !scan.src) return;
    const frame = requestAnimationFrame(() => {
      const panel = resultPanel.current;
      if (!panel) return;
      const { top, height } = panel.getBoundingClientRect();
      if (top < 70 || top + Math.min(height, 300) > innerHeight - 68)
        panel.scrollIntoView({ block: "start", behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [busy, scan.src, scan.choices]);

  function start(status: string) {
    task.current?.abort();
    const controller = new AbortController();
    task.current = controller;
    select(0); toggleCompare(false); report(null); setBusy(status);
    return controller;
  }

  async function check(image: File | string, sample?: string) {
    const { signal } = start("Checking artwork…");
    const entry = heading.current?.closest(".ss-entry");
    if (entry && entry.getBoundingClientRect().top < 60) entry.scrollIntoView({ block: "start" });
    setQuery(""); setScan({ sample });
    let capture: Awaited<ReturnType<typeof readFrame>> | undefined;
    try {
      capture = await readFrame(image);
      if (signal.aborted) return;
      const { src } = capture;
      setScan({ src, sample });
      const [index] = await Promise.all([artworkIndex().catch(() => []),
        new Promise(resolve => setTimeout(resolve, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 650))]);
      if (signal.aborted) return;
      const reference = hasDetail(capture.grid) ? compareFrames(capture.grid, index) : null;
      const item = reference && builtIn(reference.id, gaming);
      if (item) {
        setScan({ src, grid: capture.grid, sample, reference, items: [item] });
        return;
      }
      setScan({ src, grid: capture.grid });
      setBusy("Reading on this device…");
      const { readScreenshot } = await import("../../lib/screenshot-reader");
      const { choices, failed } = await readScreenshot(src, signal);
      if (signal.aborted) return;
      setQuery(choices[0] || "");
      setScan({ src, grid: capture.grid, hints: choices, notice: failed ? "Couldn’t read the text on this device." : "" });
    } catch (error) {
      if (!signal.aborted) setScan(capture ? { ...capture, hints: [], notice: "Couldn’t read a title. Try a closer crop or type a name." }
        : { error: error instanceof Error ? error.message : "Try a different screenshot." });
    } finally {
      if (!signal.aborted) setBusy("");
    }
  }

  async function search() {
    if (busy || query.trim().length < 2) return;
    const controller = start("Searching Scene…");
    const current = { ...scan, review: undefined, choices: undefined };
    const timer = setTimeout(() => {
      if (controller.signal.aborted) return;
      controller.abort(); setBusy(""); setScan({ ...current, notice: "Search timed out. Try again." });
    }, 20000);
    try {
      const result = await searchByName(query, gaming, controller.signal);
      if (controller.signal.aborted) return;
      setBusy("Comparing catalogue images…");
      const comparison = scan.grid ? await compareResults(scan.grid, result.items, controller.signal).catch(() => null) : null;
      const reference = comparison?.reference;
      if (controller.signal.aborted) return;
      if (reference) select(Math.max(0, result.items.findIndex(t => t.id === reference.id)));
      setScan({ ...current, ...result, reference, compared: undefined });
    } catch {
      if (!controller.signal.aborted) setScan({ ...current, notice: "Search is unavailable. Check your connection and try again." });
    } finally {
      clearTimeout(timer);
      if (!controller.signal.aborted) setBusy("");
    }
  }
  async function checkStills(pool: Pool, review?: Scan["review"]) {
    if (!scan.grid || !scan.src) return;
    const controller = start("Finding stills…");
    const { signal } = controller;
    const deadline = performance.now() + 20000;
    const timeout = setTimeout(() => {
      if (signal.aborted) return;
      controller.abort();
      setScan({ ...scan, notice: "The check timed out. Please try again." });
      setBusy("");
    }, 20000);
    try {
      const items = pool === "saved" ? library : scan.popularItems ?? await popularCandidates(gaming, signal);
      if (signal.aborted) return;
      // Hand the remaining time to the comparison. Aborting this whole task
      // mid-download would discard the images that are ready to resume.
      clearTimeout(timeout);
      const offset = scan.offsets?.[pool] ?? 0;
      const group = review?.group ?? items.slice(offset, offset + batchSize);
      setBusy(review?.stills.galleries ? "Finding the remaining stills…" :
        review?.stills.pause ? "Finishing the check…" : "Comparing stills…");
      const { reference, shared, count, more: stills, added, extra, issue } = await compareResults(scan.grid, group, signal, {
        mode: "stills", deadline, review: review?.stills,
        progress(finished, total) {
          if (!signal.aborted) report({ finished, total });
        },
      });
      if (signal.aborted) return;
      const found = reference && group.find(item => item.id === reference.id);
      const next = offset + group.length;
      // Only move to the next group once the first image pass has started.
      const keepPage = (review && !review.stills.galleries) || stills?.galleries || (issue && !stills);
      const offsets = keepPage ? scan.offsets : {
        ...scan.offsets, [pool]: (count || stills) && next < items.length ? next : 0,
      };
      const label = pool === "saved" ? "saved" : "popular";
      const summary = count + " " + label + (count === 1 ? " title" : " titles");
      const retry = !issue && extra && !added && !found && review
        ? { ...review, stills: { ...review.stills, pause: undefined } } : undefined;
      setScan({ ...scan, reference, items: found ? [found] : undefined,
        choices: shared && group.filter(item => shared.includes(item.id)),
        popularItems: pool === "popular" ? items : scan.popularItems,
        review: stills ? { pool, group, stills } : retry,
        offsets,
        compared: pool,
        notice: stills?.galleries ? "Some titles couldn’t be checked. Resume to retry just those titles." :
          issue === "interrupted" ? "The download stopped. Resume to retry only the missing images." :
          issue === "catalogue" ? "Some titles couldn’t be checked. Try again or search by title." :
          issue === "unavailable" ? "Some images are unavailable. Try another selection or search by title." :
          stills?.pause ? "Some images took too long to load. Resume to check just the ones left." :
          issue === "timeout" ? "The catalogue took too long to respond. Try again or search by title." :
          shared ? "These titles share the same image. Choose one to check its details." :
          !count ? "No stills were available. Try again or search by title." :
          extra && !added ? "Couldn’t load more stills. Try again or search by title." :
          found ? undefined : "Checked " + summary + (extra ? ", including extra stills." : ".") +
            (count < group.length ? " Some stills were unavailable." : ""),
      });
    } catch {
      if (!signal.aborted) setScan({ ...scan, notice: "Stills are unavailable. Try again or search by title." });
    } finally {
      clearTimeout(timeout);
      if (!signal.aborted) { report(null); setBusy(""); }
    }
  }

  function edit() {
    setScan({ ...scan, reference: null, items: undefined, compared: undefined, review: undefined, notice: undefined });
    select(0); toggleCompare(false);
  }
  function chooseTitle(index: number) {
    if (!scan.choices) return;
    select(index);
    setScan({ ...scan, items: scan.choices, choices: undefined, review: undefined, notice: undefined });
    requestAnimationFrame(() => resultPanel.current?.querySelector<HTMLElement>(".ss-title h3")?.focus());
  }
  const review = scan.review;
  const pending = review?.stills.pause?.pending.length;
  const galleries = review?.stills.galleries;
  const paused = !!(pending || galleries);
  const showSaved = library.length > 0 && !(galleries && review.pool === "saved");
  const showPopular = !(galleries && review.pool === "popular");
  const stillOptions = scan.grid && hasDetail(scan.grid) && <div className="ss-stills">
    {review && <>
      <button type="button" className="ss-more-stills" onClick={() => void checkStills(review.pool, review)}>
        <ScanLine size={17}/>{paused ? "Resume check" : "Check more stills"}
      </button>
      <small>{galleries ? galleries.checked + " of " + review.group.length + " titles checked for stills." :
        pending ? pending + (pending === 1 ? " image left" : " images left") + " in this check." :
        "Try up to 3 more shots per title in this group."}</small>
    </>}
    {(showSaved || showPopular) && <>
      <h4>{review ? "Or check other titles" : "Compare without a title"}</h4>
      <div>
        {showSaved && <button type="button" onClick={() => void checkStills("saved")}>
          <Library size={17}/>{scan.offsets?.saved ? "More saved" : "Saved"}
        </button>}
        {showPopular && <button type="button" onClick={() => void checkStills("popular")}>
          <TrendingUp size={17}/>{scan.offsets?.popular ? "More popular" : "Popular"}
        </button>}
      </div>
    </>}
    {!review && <small>Works best with a similar shot. Scene fetches stills for up to {batchSize} titles by catalogue ID.</small>}
  </div>;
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
      <div ref={resultPanel} className="ss-result" aria-live="polite" aria-atomic="true">
        {busy ? <div className="ss-other"><ScanLine size={36}/><h3>{busy}</h3>
          {progress && <progress aria-label="Stills checked" value={progress.finished} max={progress.total}/>}
          {busy === "Reading on this device…" && stillOptions}
        </div> :
        match ? <div className="ss-found" key={match.id}>
          <div className="ss-status">{exact ? <CircleCheck size={17}/> : <CircleHelp size={17}/>}
            {exact ? "Image matched" : reference ? "Possible match" : "Catalogue result"}
            {scan.compared && <small>{scan.compared === "saved" ? "Saved" : "Popular"}</small>}
          </div>
          <div className="ss-title">
            {/* eslint-disable-next-line @next/next/no-img-element -- Catalogue artwork. */}
            {poster && <img src={poster} alt="" onError={e => { e.currentTarget.hidden = true; }}/>}
            <div><span>{format(match)}</span><h3 tabIndex={-1}>{match.name}</h3><p>{metadata(match)}</p>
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
          <h3><SearchX size={22}/>{paused ? "Check paused" : scan.items ? "No results for that title" : scan.hints?.length && !scan.compared ? "Check the title" : "No clear match"}</h3>
          {scan.notice && <p role="status">{scan.notice}</p>}
          {scan.choices && <div className="ss-list ss-choices" role="group" aria-label="Titles sharing this image">
            {scan.choices.map((item, i) => <button type="button" key={item.id} onClick={() => chooseTitle(i)}>
              <span>{item.name}</span>
              <span>{[format(item), "kind" in item ? item.year : item.date?.slice(0, 4), "kind" in item ? null : item.edition].filter(Boolean).join(" · ")}</span>
            </button>)}
          </div>}
          {!scan.hints?.length && stillOptions}
          <p>{scan.hints?.length ? "Review the suggestion and remove any private text before searching." :
            stillOptions ? "Or enter a title" : "Try a clearer frame or enter a title."}</p>
          {(scan.hints?.length ?? 0) > 1 && <div className="ss-list">{scan.hints?.map(hint =>
            <button key={hint} type="button" aria-pressed={hint === query} onClick={() => setQuery(hint)}>{hint}</button>)}</div>}
          <input type="text" aria-label="Title to search" placeholder={gaming ? "Film, TV series or game" : "Film or TV series"}
            value={query} autoComplete="off" maxLength={100} onChange={e => setQuery(e.target.value)}/>
          <button type="submit" className="ss-primary" disabled={query.trim().length < 2}><Search size={17}/>Search catalogue</button>
          {!!scan.hints?.length && stillOptions}
        </form> : <div className="ss-other">{scan.error ? <><CircleHelp size={36}/><h3>Can’t read that image</h3><p role="alert">{scan.error}</p></>
          : <><ScanLine size={36}/><h3>What’s on screen?</h3>
            <p>Choose a screenshot, poster or game cover. If the title is missing, compare the frame with catalogue stills.</p></>}</div>}
        {match && scan.notice && !busy && <p className="ss-notice">{scan.notice}</p>}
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
    <p className="ss-private"><LockKeyhole size={15}/><span>Images stay on this device. Scene sends only confirmed search text or catalogue IDs to look up titles.</span></p>
  </section>;
}
