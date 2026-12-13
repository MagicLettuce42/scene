"use client";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowUpRight, Check, ChevronRight, Layers, ListOrdered, Play, Plus } from "lucide-react";
import { type Title, sameTitle } from "../../lib/catalogue";
import { type Game, gamePlatformLabels, gameStatuses } from "../../lib/gaming-state";
import { type Manga, mangaStatuses } from "../../lib/manga-state";
import {
  type Franchise,
  franchises,
  matchesFranchise,
  gameYear,
  orderGuide,
  guideProgress,
  type GuideEntry,
} from "../../lib/franchises";
import { cachedJSON } from "../../lib/client-cache";
import { findFeedback } from "../../lib/preferences";
import { titleKey } from "../../lib/library-state";
import { localDay } from "../../lib/scene-shelf";
import { serviceLabel, type HubProps } from "./scene-items";
import GameArtwork from "./game-artwork";
import { Poster } from "./catalogue-cards";

export function FranchiseLinks({ open, only }: { open: (name: string) => void; only?: Franchise }) {
  return (
    <section className="world-links" aria-label="Franchises">
      {!only && (
        <div className="scene-heading">
          <h2>Explore a franchise</h2>
        </div>
      )}
      <div>
        {(only ? [only] : franchises).map((f) => (
          <button key={f.name} data-world={f.tone} onClick={() => open(f.name)}>
            <img alt="" src={"/games/" + f.art} loading="lazy" />
            <span>
              {only && <small>Explore franchise</small>}
              {f.name}
            </span>
            <ChevronRight size={20} />
          </button>
        ))}
      </div>
    </section>
  );
}
const formats = { movie: "Film", series: "TV series", game: "Game", manga: "Manga" };
const tabs = { all: "All", movie: "Films", series: "TV", game: "Games", manga: "Manga" };
type Props = Pick<HubProps, "library" | "notice"> & {
  franchise: Franchise;
  back: () => void;
  titles: Title[];
  games: Game[];
  open: (title: Title) => void;
  selected: string[];
  busy: boolean;
  gameMessage: string;
  moreGames?: () => void;
  moreTitles?: () => void;
  moreError: string;
};

function MangaArt({ manga }: { manga: Manga }) {
  const [error, setError] = useState(false);
  return manga.poster && !error ? (
    <img loading="lazy" src={manga.poster} alt="" referrerPolicy="no-referrer" onError={() => setError(true)} />
  ) : (
    <Layers aria-hidden="true" />
  );
}

function GuideActions({ row, library, notice }: Pick<Props, "library" | "notice"> & { row: GuideEntry }) {
  if ("title" in row) return null;
  const game = row.format === "game";
  const status = game ? library.games[row.game.id] : library.manga[row.manga.id]?.progress.status;
  const choices = game ? gameStatuses : mangaStatuses;
  return (
    <div className="guide-actions">
      <p>{row.detail}</p>
      <div>
        {choices.map((choice) => (
          <button
            key={choice.id}
            aria-pressed={status === choice.id}
            onClick={() => {
              const saved =
                row.format === "game"
                  ? library.setGameStatus(
                      row.game.id,
                      choice.id as (typeof gameStatuses)[number]["id"],
                      row.game,
                    )
                  : library.updateManga(row.manga, {
                      status: choice.id as (typeof mangaStatuses)[number]["id"],
                    });
              if (saved) notice(row.name + " · " + choice.label);
            }}
          >
            {status === choice.id && <Check size={15} />}
            {choice.label}
          </button>
        ))}
      </div>
      <a
        href={game ? row.game.sourceUrl : "https://kitsu.app/manga/" + row.manga.slug}
        target="_blank"
        rel="noopener noreferrer"
      >
        {game ? "Game details" : "View on Kitsu"}
        <ArrowUpRight size={16} />
      </a>
    </div>
  );
}

export default function FranchiseGuide({
  franchise,
  library,
  notice,
  titles,
  games,
  open,
  selected,
  back,
  busy,
  gameMessage,
  moreGames,
  moreTitles,
  moreError,
}: Props) {
  const [order, setOrder] = useState<"release" | "story">("release");
  const mode = library.gamingEnabled ? order : "release";
  const [format, setFormat] = useState<keyof typeof tabs>("all");
  const [expanded, setExpanded] = useState("");
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [books, setBooks] = useState({ items: [] as Manga[], page: 0, more: false, error: false });
  const name = franchise.name;
  useEffect(() => {
    const controller = new AbortController();
    cachedJSON<{ manga: Manga[]; hasMore: boolean }>(
      "/api/manga?" + new URLSearchParams({ q: name, page: String(page) }),
      AbortSignal.any([controller.signal, AbortSignal.timeout(18000)]),
      retry > 0,
    )
      .then((data) => {
        if (!controller.signal.aborted)
          setBooks((old) => ({
            items: [...old.items, ...(data.manga || [])],
            page,
            more: data.hasMore,
            error: false,
          }));
      })
      .catch(() => {
        if (!controller.signal.aborted) setBooks((old) => ({ ...old, error: true }));
      });
    return () => controller.abort();
  }, [name, page, retry]);
  const today = localDay(new Date());
  const rows: GuideEntry[] = [];
  for (const title of titles) {
    const detail = serviceLabel(title, selected);
    const feedback = findFeedback(library.feedback, title);
    if (
      !matchesFranchise(franchise, title.name) ||
      !detail ||
      feedback?.hidden ||
      rows.some((r) => "title" in r && sameTitle(r.title, title))
    )
      continue;
    rows.push({
      key: "screen:" + titleKey(title),
      name: title.name,
      format: title.kind,
      title,
      year: title.year,
      detail,
      done: !!feedback?.watched,
      started: library.tracking.some((t) => sameTitle(t.title, title)),
      available: true,
    });
  }
  if (library.gamingEnabled)
    for (const game of new Map(
      [...Object.values(library.gameDetails), ...games].map((g) => [g.id, g]),
    ).values()) {
      if (!matchesFranchise(franchise, game.name)) continue;
      const status = library.games[game.id];
      rows.push({
        key: "game:" + game.id,
        format: "game",
        game,
        name: game.name,
        year: gameYear(game),
        detail:
          [game.edition, gamePlatformLabels(game).join(" · ")].filter(Boolean).join(" · ") ||
          "See game details",
        done: status === "finished",
        started: status === "playing",
        available: game.date ? game.date <= today : game.released,
      });
    }
  const manga = new Map(
    [...Object.values(library.manga).map((x) => x.manga), ...books.items].map((b) => [b.id, b]),
  );
  for (const book of manga.values()) {
    if (!matchesFranchise(franchise, book.name)) continue;
    const status = library.manga[book.id]?.progress.status;
    rows.push({
      key: "manga:" + book.id,
      name: book.name,
      format: "manga",
      manga: book,
      year: Number(book.startDate?.slice(0, 4)) || null,
      detail: book.volumes ? book.volumes + " volumes" : "Kitsu",
      done: status === "completed",
      started: status === "reading",
      available: status !== "dropped" && status !== "paused" && (!book.startDate || book.startDate <= today),
    });
  }
  const ordered = orderGuide(rows, mode).filter(
    (r) =>
      mode === "story" ||
      format === "all" ||
      r.format === format ||
      (format === "game" && !library.gamingEnabled),
  );
  const { next, finished, percent } = guideProgress(ordered);
  const loading = busy || (!books.error && books.page !== page);
  function select(row: GuideEntry) {
    if ("title" in row) open(row.title);
    else setExpanded(expanded === row.key ? "" : row.key);
  }
  return (
    <section className="franchise" aria-label={name + " franchise"}>
      <button className="world-back" onClick={back}>
        <ArrowLeft size={17} />
        Search results
      </button>
      <header data-world={franchise.tone}>
        <img alt="" src={"/games/" + franchise.art} />
        <div>
          <small>
            <Layers size={15} />
            Franchise guide
          </small>
          <h1>{name}</h1>
          {ordered.length > 0 ? (
            <div className="world-progress">
              <span>
                {finished} of {ordered.length} finished <b>{percent}%</b>
              </span>
              <progress aria-label="Completion of listed titles" max={ordered.length} value={finished} />
            </div>
          ) : (
            <span>{loading ? "Finding titles…" : "No matching titles"}</span>
          )}
        </div>
      </header>
      <div className="guide-order">
        <h2>{mode === "story" ? "Game timeline" : "Timeline"}</h2>
        {library.gamingEnabled && franchise.name === "Resident Evil" ? (
          <label>
            <ListOrdered size={18} />
            <select
              aria-label="Timeline order"
              value={mode}
              onChange={(e) => {
                setOrder(e.target.value as typeof order);
                setExpanded("");
              }}
            >
              <option value="release">Release year</option>
              <option value="story">Story order</option>
            </select>
          </label>
        ) : (
          <span>Release year</span>
        )}
      </div>
      {mode === "release" ? (
        <div className="scene-segments" role="group" aria-label="Franchise format">
          {(Object.keys(tabs) as (keyof typeof tabs)[])
            .filter((id) => id !== "game" || library.gamingEnabled)
            .map((id) => (
              <button
                key={id}
                aria-pressed={id === format}
                onClick={() => {
                  setFormat(id);
                  setExpanded("");
                }}
              >
                {tabs[id]}
              </button>
            ))}
        </div>
      ) : (
        <p>Selected games in story order. The events of 2 and 3 overlap. Both versions of 4 are included.</p>
      )}
      {next && (
        <button
          className="guide-next"
          onClick={() => {
            if ("title" in next) return open(next.title);
            setExpanded(next.key);
            document.getElementById("guide-" + next.key)?.scrollIntoView({ block: "center" });
          }}
        >
          <Play size={18} fill="currentColor" />
          <span>
            <small>
              {next.started ? "Continue" : "Up next"} · {formats[next.format]}
            </small>
            <strong>{next.name}</strong>
          </span>
          <ChevronRight size={19} />
        </button>
      )}
      <div className="guide-list">
        {ordered.map((row) => (
          <div key={row.key} id={"guide-" + row.key}>
            <button
              className="guide-row"
              onClick={() => select(row)}
              aria-expanded={"title" in row ? undefined : expanded === row.key}
            >
              <span className="scene-thumbnail" aria-hidden="true">
                {"title" in row ? (
                  <Poster title={row.title} decorative />
                ) : row.format === "game" ? (
                  <GameArtwork game={row.game} decorative />
                ) : (
                  <MangaArt manga={row.manga} />
                )}
              </span>
              <span>
                <small>
                  {[formats[row.format], row.year, row.started && "In progress"].filter(Boolean).join(" · ")}
                </small>
                <strong>{row.name}</strong>
                <span>{row.detail}</span>
              </span>
              {row.done ? (
                <Check aria-label="Finished" className="world-check" size={20} />
              ) : (
                <ChevronRight size={19} />
              )}
            </button>
            {expanded === row.key && <GuideActions {...{ row, library, notice }} />}
          </div>
        ))}
      </div>
      {loading && <p role="status">Checking more titles…</p>}
      {!loading && !ordered.length && <p>No matches here yet. Try another format or return to search.</p>}
      {mode === "release" && (
        <div className="guide-footer">
          <p>
            Progress covers the titles shown. Films and TV follow your services and filters, including watched
            titles. Undated entries appear last.
          </p>
          {moreError && <p role="alert">{moreError}</p>}
          {moreTitles && (
            <button disabled={busy} onClick={moreTitles}>
              <Plus size={16} />
              More films &amp; TV
            </button>
          )}
          {gameMessage && <p>{gameMessage}</p>}
          {moreGames && (
            <button disabled={busy} onClick={moreGames}>
              <Plus size={16} />
              More games
            </button>
          )}
          {books.error ? (
            <button
              onClick={() => {
                setBooks({ ...books, error: false });
                setRetry(retry + 1);
              }}
            >
              Manga unavailable · Retry
            </button>
          ) : (
            books.more && (
              <button disabled={books.page !== page} onClick={() => setPage(page + 1)}>
                <Plus size={16} />
                More manga
              </button>
            )
          )}
        </div>
      )}
    </section>
  );
}
