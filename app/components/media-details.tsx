"use client";

import { createContext, useContext, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, BookOpen, Bookmark, Gamepad2, Plus, X } from "lucide-react";
import { gamePlatformLabels, gameReleaseLabel, gameStatuses, type Game, type GameStatus } from "../../lib/gaming-state";
import { mangaStatuses, type Manga, type MangaStatus } from "../../lib/manga-state";
import { londonDate } from "../../lib/episode-calendar";
import type { useLibrarySync } from "../../lib/use-library-sync";
import GameArtwork from "./game-artwork";
import { GameGuideButton } from "./game-guide-access";
import GameProgress, { type GameProgressLibrary } from "./game-progress";
import ProgressNotes, { type NotesLibrary } from "./progress-notes";
import TitleSynopsis from "./title-synopsis";

type Item = Game | Manga;
type Library = NotesLibrary & GameProgressLibrary & Pick<ReturnType<typeof useLibrarySync>, "games" | "manga" | "setGameStatus" | "updateManga">;
const OpenDetails = createContext<((item: Item) => void) | null>(null);

function source(item: Item) {
  return "sourceUrl" in item ? item.sourceUrl : "https://kitsu.app/manga/" + item.slug;
}

function countLabel(value: number, unit: string) {
  return value + " " + unit + (value === 1 ? "" : "s");
}

export function MediaDetailButton({ item, className, children, label: customLabel }: {
  item: Item; className: string; children: ReactNode; label?: string;
}) {
  const open = useContext(OpenDetails);
  const label = customLabel ?? (typeof children === "string" ? undefined : ("sourceUrl" in item ? "Game" : "Manga") + " details for " + item.name);
  return open ? (
    <button type="button" className={className} aria-label={label} aria-haspopup="dialog" onClick={() => open(item)}>
      {children}
    </button>
  ) : (
    <a className={className} href={source(item)} target="_blank" rel="noopener noreferrer" aria-label={label}>{children}</a>
  );
}

export function MediaDetailsProvider({ library, children }: { library: Library; children: ReactNode }) {
  const [item, setItem] = useState<Item | null>(null);
  return (
    <OpenDetails.Provider value={setItem}>
      {children}
      {item && <MediaDialog item={item} library={library} close={() => setItem(null)} />}
    </OpenDetails.Provider>
  );
}

export function MangaCover({ manga }: { manga: Manga }) {
  const [failed, setFailed] = useState(false);
  if (failed || !manga.poster) return <span className="poster-fallback">Cover unavailable</span>;
  return <img src={manga.poster} onLoad={event => event.currentTarget.setAttribute("data-ready", "")} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />;
}

function MediaDialog({ item, library, close }: { item: Item; library: Library; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const [error, setError] = useState("");
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const game = "sourceUrl" in item;
  const Icon = game ? Gamepad2 : BookOpen;
  const art = game ? <GameArtwork game={item} decorative original priority /> : <MangaCover manga={item} />;
  const status = game ? library.games[item.id] : library.manga[item.id]?.progress.status;
  const progress = !game && library.manga[item.id]?.progress;
  const chapterLimit = (!game && item.chapters) || 100000;
  const facts = game ? [item.genre, gameReleaseLabel(item, londonDate()), item.edition] : [
    item.publication, item.startDate?.slice(0, 4),
    item.chapters != null && countLabel(item.chapters, "chapter"), item.volumes != null && countLabel(item.volumes, "volume"),
  ];
  function save(next: string) {
    const queued = game ? library.setGameStatus(item.id, next as GameStatus, item)
      : library.updateManga(item, { status: next as MangaStatus });
    setError(queued ? "" : "Scene couldn’t save this change. Try again.");
  }
  return (
    <dialog ref={ref} className="modal title-modal media-dialog" aria-labelledby={heading}
      onCancel={event => { event.preventDefault(); close(); }}
      onClick={event => { if (event.target === event.currentTarget) close(); }}
      onScroll={event => {
        const dialog = event.currentTarget;
        const hero = dialog.querySelector<HTMLElement>(".title-hero");
        dialog.toggleAttribute("data-scrolled", dialog.scrollTop > (hero?.offsetHeight || 0) - 54);
      }}>
      <div className="modal-toolbar">
        <span className="film-bar-name" aria-hidden="true">{item.name}</span>
        <button className="close-dialog" aria-label="Close dialog" onClick={close}><X size={21} /></button>
      </div>
      <div className="modal-inner">
        <header className="title-hero no-landscape">
          <div className="hero-glow" aria-hidden="true">{art}</div>
          <div className="hero-print" aria-hidden="true">{art}</div>
          <div className="hero-text">
            <div className="hero-type"><Icon size={16} aria-hidden="true" />{game ? "Game" : "Manga"}</div>
            <h2 id={heading}>{item.name}</h2>
            <div className="hero-facts"><span>{facts.filter(Boolean).join(" · ")}</span></div>
          </div>
        </header>
        <div className="film-body">
          <div className="media-choices">
            {status ? (
              <label>
                <span className="sr-only">Status for {item.name}</span>
                <select value={status} onChange={event => save(event.target.value)}>
                  {(game ? gameStatuses : mangaStatuses).map(option =>
                    <option key={option.id} value={option.id}>{option.label}</option>)}
                </select>
              </label>
            ) : (
              <button className="button primary" onClick={() => save(game ? "later" : "planned")}>
                <Bookmark size={18} aria-hidden="true" /> {game ? "Play later" : "Want to read"}
              </button>
            )}
            {game && <GameGuideButton game={item} />}
            {!game && progress && progress.chapters < chapterLimit && (
              <button className="button secondary" aria-label="Mark one more chapter read" onClick={() => {
                const chapters = Math.min(chapterLimit, Math.round((progress.chapters + 1) * 10) / 10);
                const status = item.chapters && chapters >= item.chapters ? "completed" : "reading";
                setError(library.updateManga(item, { chapters, status }) ? "" : "Couldn’t update your progress.");
              }}><Plus size={16} aria-hidden="true" />1 chapter</button>
            )}
          </div>
          {error && <p role="alert" className="error-notice">{error}</p>}
          {game && gamePlatformLabels(item).length > 0 && (
            <ul className="media-platforms" aria-label="Platforms">
              {gamePlatformLabels(item).map(name => <li key={name}>{name}</li>)}
            </ul>
          )}
          {progress && <p className="media-progress" role="status">{countLabel(progress.chapters, "chapter")} · {countLabel(progress.volumes, "volume")} read</p>}
          {game && (status || library.gameProgress[item.id]) && <GameProgress key={item.id} game={item} library={library} />}
          <ProgressNotes library={library} target={game
            ? { kind: "game", id: item.id }
            : { kind: "chapter", id: item.id, read: progress ? progress.chapters : 0 }} />
          <TitleSynopsis hidden={library.spoilerFree} text={item.summary || ""} />
          <a className="media-source" href={source(item)} target="_blank" rel="noopener noreferrer">
            {game ? item.source === "igdb" ? "View on IGDB" : "Official game page" : "View on Kitsu"}
            <ArrowUpRight size={17} aria-hidden="true" />
          </a>
        </div>
      </div>
    </dialog>
  );
}
