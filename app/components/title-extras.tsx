"use client";
import { findFeedback } from "../../lib/preferences";
import PersonPortrait from "./person-portrait";
import type { Person } from "../../lib/people";
import { useEffect, useState, type ReactNode } from "react";
import {
  Bookmark,
  BookmarkCheck,
  CircleCheck,
  CirclePlay,
  Tv,
  ListVideo,
  Star,
  RotateCcw,
  UsersRound,
  ChevronDown,
} from "lucide-react";
import { cachedJSON } from "../../lib/client-cache";
import { type Title, type TitleExtras } from "../../lib/catalogue";
import { visibleSuggestions } from "../../lib/preferences";
import { TitleCard, type CardActions } from "./catalogue-cards";
export default function TitleExtrasPanel({
  title,
  hideWatched,
  onPerson,
  tracking,
  children,
  ...actions
}: CardActions & {
  title: Title;
  hideWatched: boolean;
  onPerson: (person: Person) => void;
  tracking?: boolean;
  children?: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const id =
      title.tmdbId && actions.selected.length
        ? `tmdb-${title.kind === "movie" ? "movie" : "tv"}-${title.tmdbId}`
        : "",
    key = id
      ? "/api/title/" +
        id +
        "/extras?" +
        new URLSearchParams({ services: [...actions.selected].sort().join(","), offer: actions.offer })
      : "";
  const url = key.trim();
  const [state, setState] = useState<{ url: string; data: TitleExtras | null; error: string }>({
      url: "",
      data: null,
      error: "",
    }),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    cachedJSON<TitleExtras>(url, controller.signal, retry > 0)
      .then((data) => {
        if (!controller.signal.aborted) setState({ url, data, error: "" });
      })
      .catch((e) => {
        if (!controller.signal.aborted) setState({ url, data: null, error: e.message });
      });
    return () => controller.abort();
  }, [url, retry]);
  const data = state.url === url ? state.data : null,
    related = visibleSuggestions(data?.recommendations || [], actions.feedback, hideWatched);
  const series = title.kind === "series";
  function showOptions(button: HTMLButtonElement) {
    const dialog = button.closest("dialog");
    if (!dialog) return;
    const episodes = dialog.querySelector<HTMLDetailsElement>(".film-episodes");
    if (series && episodes) episodes.open = true;
    const target = dialog.querySelector<HTMLElement>(series ? ".film-episodes > summary" : "#where-to-watch");
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "start" });
  }
  const saved = actions.isSaved(title);
  const watched = !!findFeedback(actions.feedback, title)?.watched;
  return (
    <>
      <div className="film-actions" role="group" aria-label="Title actions">
        <button className="film-primary" onClick={event => showOptions(event.currentTarget)}>
          {series ? <ListVideo aria-hidden="true" /> : <Tv aria-hidden="true" />}
          {series ? (tracking ? "My episodes" : "Track episodes") : "Where to watch"}
        </button>
        <button
          aria-label={saved ? "Saved · Remove from watchlist" : "Save to watchlist"}
          aria-pressed={saved}
          onClick={() => actions.onSave(title)}
        >
          {saved ? <BookmarkCheck /> : <Bookmark />}
          {saved ? "Saved" : "Save"}
        </button>
        <button
          aria-label={watched ? "Watched · Mark as unwatched" : "Mark as watched"}
          aria-pressed={watched}
          onClick={() => actions.onFeedback(title, "watched")}
        >
          <CircleCheck fill={watched ? "currentColor" : "none"} />
          Watched
        </button>
        {data?.trailer && (
          <a
            className="trailer-button"
            href={data.trailer.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Trailer on ${data.trailer.url.includes("youtube.com") ? "YouTube" : "Vimeo"}`}
          >
            <CirclePlay />
            Trailer
          </a>
        )}
      </div>
      {children}
      {url && (
        <details className="film-section film-cast" onToggle={(e) => setExpanded(e.currentTarget.open)}>
          <summary className="film-line">
            <UsersRound />
            Cast &amp; similar titles
            <ChevronDown className="film-caret" />
          </summary>
          {expanded && (
            <div className="title-extras">
              {title.dataSource === "tmdb" && Boolean(title.rating) && (
                <p className="detail-rating">
                  <Star size={18} />
                  <strong>{title.rating!.toFixed(1)} / 10</strong>
                  <span>
                    TMDB audience rating
                    {title.voteCount ? ` · ${title.voteCount.toLocaleString("en-GB")} votes` : ""}
                  </span>
                </p>
              )}
              {state.url === url && state.error ? (
                <div className="error-notice">
                  {state.error}
                  <button
                    onClick={() => {
                      setState({ url, data: null, error: "" });
                      setRetry((n) => n + 1);
                    }}
                  >
                    <RotateCcw size={14} /> Retry extras
                  </button>
                </div>
              ) : !data ? (
                <div className="cast-loading" role="status">
                  <span className="sr-only">Loading cast and similar titles…</span>
                  {[0, 1, 2, 3].map((i) => <span key={i} className="loading-shape" aria-hidden="true" />)}
                </div>
              ) : (
                <>
                  <h3>Cast</h3>
                  {data.cast.length ? (
                    <div className="cast-list">
                      {data.cast.map((p) => (
                        <button
                          className="cast-person"
                          key={p.id}
                          onClick={() => onPerson({ ...p, department: "Acting" })}
                        >
                          <PersonPortrait name={p.name} photo={p.photo} decorative />
                          <strong>{p.name}</strong>
                          <span>{p.character}</span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="fine-print">Cast information is not available.</p>
                  )}
                  {Boolean(data.directors?.length) && (
                    <>
                      <h3>Directed by</h3>
                      <div className="director-list">
                        {data.directors!.map((p) => (
                          <button className="button secondary" key={p.id} onClick={() => onPerson(p)}>
                            {p.name}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          )}
          {expanded && data && (
            <div className="title-extras">
              <div className="related-heading">
                <h3>More like this</h3>
                <p>Available on your services</p>
              </div>
              {related.length ? (
                <div className="discovery-row related-row">
                  {related.map((t) => (
                    <TitleCard key={t.id} title={t} {...actions} />
                  ))}
                </div>
              ) : (
                <p className="fine-print">No similar titles match your services and preferences right now.</p>
              )}
              {data.message && (
                <p className="fine-print">
                  {data.message}
                  <button
                    className="text-button"
                    onClick={() => {
                      setState({ url, data: null, error: "" });
                      setRetry((n) => n + 1);
                    }}
                  >
                    Retry
                  </button>
                </p>
              )}
            </div>
          )}
        </details>
      )}
    </>
  );
}
