"use client";
import { createContext, lazy, Suspense, useContext, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { BookOpen, ChevronRight, Trophy, X } from "lucide-react";
import { guideForGame, guides, type Guide, type GuideLibrary } from "../../lib/game-guides";
import type { Game } from "../../lib/gaming-state";
import type { useLibrarySync } from "../../lib/use-library-sync";
import SectionBoundary from "./section-boundary";
import SyncStatus from "./sync-status";

const Reader = lazy(() => import("./game-guide"));
type Awards = "ps5" | "xbox";
type GuideView = { guide: Guide; awards?: Awards };
type Access = { open: (guide: Guide, awards?: Awards) => void; saved: GuideLibrary; defaultXbox: boolean };
const GuideContext = createContext<Access | null>(null);
type Library = ReturnType<typeof useLibrarySync>;

function GuideWindow({ guide, awards, library, close }: GuideView & { library: Library; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog className="gg-window" ref={dialog} aria-label={guide.name + " game guide"}
      onCancel={e => { e.preventDefault(); close(); }}
      onClick={e => { if (e.target === dialog.current) close(); }}>
      <div className="gg-panel">
        <header className="gg-top">
          <strong><BookOpen size={18} /> Game guide</strong>
          <SyncStatus compact status={library.status} message={library.message} pending={library.pending}
            syncNow={library.syncNow} storageWarning={library.storageWarning} />
          <button type="button" aria-label="Close game guide" className="gg-close" onClick={close}><X size={21} /></button>
        </header>
        <SectionBoundary section={guide.id}>
          <Suspense fallback={<p className="gg-wait" role="status">Opening guide…</p>}>
            <Reader guide={guide}
              showAwards={!!awards}
              preferXbox={awards ? awards === "xbox" : prefersXbox(library)} progress={library.gameGuides[guide.id] ?? {}}
              save={(values, replace) => library.setGuideProgress(guide.id, values, replace)} />
          </Suspense>
        </SectionBoundary>
      </div>
    </dialog>
  );
}

function prefersXbox(library: Library) {
  return library.gamingPlatforms.includes("xbox") && !library.gamingPlatforms.includes("ps5");
}

export function GameGuideProvider({ library, children }: { library: Library; children: ReactNode }) {
  const [selected, select] = useState<GuideView | null>(null);
  const enabled = library.gamingEnabled && library.ready;
  return (
    <GuideContext.Provider value={enabled ? { open: (guide, awards) => select({ guide, awards }), saved: library.gameGuides, defaultXbox: prefersXbox(library) } : null}>
      {children}
      {enabled && selected && <GuideWindow {...selected} library={library} close={() => select(null)} />}
    </GuideContext.Provider>
  );
}

export function GameAwardsButton({ game, platform }: { game: Game; platform?: string }) {
  const access = useContext(GuideContext);
  const guide = guideForGame(game);
  if (!guide || !access) return null;
  const xbox = platform ? /^xbox/i.test(platform) : access.defaultXbox;
  if (platform && !xbox && !/^(PS5|PlayStation 5)$/i.test(platform)) return null;
  const prefix = xbox ? "x" : "t";
  const earned = Object.entries(access.saved[guide.id] || {}).filter(([key, value]) => key.startsWith(prefix) && value === 1).length;
  return (
    <button type="button" className="gp-awards" aria-haspopup="dialog"
      onClick={() => access.open(guide, xbox ? "xbox" : "ps5")}>
      <Trophy size={17} aria-hidden="true" />
      <span>{xbox ? "Xbox achievements" : "PS5 trophies"}</span>
      <b>{earned} / {guide.counts[prefix]}</b>
      <ChevronRight size={17} aria-hidden="true" />
    </button>
  );
}

export function GameGuideButton({ game }: { game: Game }) {
  const access = useContext(GuideContext);
  const guide = guideForGame(game);
  if (!guide || !access) return null;
  const label = access.saved[guide.id] ? "Resume guide" : "Game guide";
  return (
    <button type="button" className="gg-open" aria-label={label + " for " + game.name}
      aria-haspopup="dialog" onClick={() => access.open(guide)}>
      <BookOpen size={16} /> {label}
    </button>
  );
}

export function GameGuideShelf() {
  const access = useContext(GuideContext);
  if (!access) return null;
  return (
    <section className="gg-shelf" aria-label="Game guides">
      {guides.map(guide => {
        const values = access.saved[guide.id];
        const story = Object.keys(values || {}).filter(k => k.startsWith("m")).length;
        return (
          <button key={guide.id} type="button" aria-haspopup="dialog" className="gg-cover"
            style={{ backgroundImage: "url(/guides/" + guide.id + "/skyline.png)" }}
            onClick={() => access.open(guide)}>
            <span className="gg-kicker"><BookOpen size={17} /> Game guide</span>
            <strong>{guide.name}</strong>
            <span>{story} of {guide.counts.m} story missions</span>
            <progress value={story} max={guide.counts.m} aria-label="Story missions" />
            <span className="gg-launch">{values ? "Resume guide" : "Open guide"} <ChevronRight size={17} /></span>
          </button>
        );
      })}
      <p className="fine-print">Track missions, collectibles, trophies and achievements by hand. Your guide progress saves to your Scene account, separately from your game status.</p>
    </section>
  );
}
