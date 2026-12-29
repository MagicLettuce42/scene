"use client";
import { SceneState } from "./scene-state";

import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Bookmark,
  Check,
  Ellipsis,
  Gamepad2,
  Shuffle,
  SlidersHorizontal,
  Sparkle,
} from "lucide-react";
import { type Title, titleForRegion } from "../../lib/catalogue";
import { useCaughtUp } from "./resume-series";
import { dailyMovies, recentFirst } from "../../lib/daily";
import { titleKey } from "../../lib/library-state";
import { cachedJSON } from "../../lib/client-cache";
import {
  episodeReleased,
  firstIncompleteSeason,
  nextEpisode,
  allEpisodesWatched,
  type EpisodeCatalogue,
} from "../../lib/episodes";
import { tonightCandidates } from "../../lib/tonight";
import { localDay, mixShelf, type ShelfItem } from "../../lib/scene-shelf";
import { myOffers } from "./catalogue-cards";
import CinemaShelf from "./cinema-shelf";
import { ItemRow, type HubProps } from "./scene-items";

function Spotlight({
  library,
  actions,
  region,
  today,
  onPick,
}: Pick<HubProps, "actions" | "onPick" | "library"> & { today: string } & {
  region: HubProps["library"]["region"];
}) {
  const [response, setResponse] = useState<{ key: string; titles: Title[] }>(),
    [offset, setOffset] = useState(0);
  const url =
    "/api/tonight?" +
    new URLSearchParams({
      mood: "any",
      kind: "movie",
      minutes: "0",
      services: [...actions.selected].sort().join(","),
      offer: actions.offer,
      page: "1",
    });
  const key = region + url;
  useEffect(() => {
    const controller = new AbortController();
    cachedJSON<{ titles: Title[] }>(url, controller.signal)
      .then(({ titles }) => {
        if (!controller.signal.aborted) setResponse({ key, titles });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResponse({ key, titles: [] });
      });
    return () => controller.abort();
  }, [key, url]);
  const pool = tonightCandidates(response?.key === key ? response.titles : [], actions.feedback, 0)
    .map((t) => titleForRegion(t, region))
    .filter((t) => myOffers(t.offers, actions.selected, actions.offer).length);
  const ranked = dailyMovies(pool, actions.feedback, library.reviews, today, actions.selected);
  const pick = ranked[offset % ranked.length],
    title = pick?.title;
  const pickKey = title ? titleKey(title) : "";
  useEffect(() => {
    onPick(pickKey);
    return () => onPick("");
  }, [pickKey, onPick]);
  if (response?.key !== key && actions.selected.length)
    return (
      <div className="scene-pick pick-loading loading-shape" role="status">
        <span className="sr-only">Choosing tonight’s pick…</span>
        <div aria-hidden="true"><span /><span /><span /></div>
      </div>
    );
  if (!title) return null;
  const saved = actions.isSaved(title);
  return (
    <article className="scene-pick">
      {title.backdrop || title.poster ? (
        <img
          key={title.id}
          src={title.backdrop || title.poster!}
          className={!title.backdrop ? "use-poster" : ""}
          alt=""
          referrerPolicy="no-referrer"
          onError={(e) => (e.currentTarget.hidden = true)}
        />
      ) : null}
      <div>
        <strong>
          <Sparkle size={17} fill="currentColor" />
          Tonight’s pick
        </strong>
        <button
          className={"scene-pick-name" + (title.name.length > 11 ? " long" : "")}
          aria-live="polite"
          onClick={() => actions.onOpen(title)}
        >
          {title.name}
        </button>
        <p className="daily-reason">{pick.reason}</p>
        <div className="scene-pick-actions">
          <button onClick={() => actions.onOpen(title)}>
            Where to watch <ArrowUpRight size={16} />
          </button>
          <button
            aria-label={saved ? "Remove from watchlist" : "Save to watchlist"}
            aria-pressed={saved}
            onClick={() => actions.onSave(title)}
          >
            <Bookmark size={18} fill={saved ? "currentColor" : "none"} />
          </button>
          {pool.length > 1 && (
            <button aria-label="Shuffle tonight’s pick" onClick={() => setOffset((n) => n + 1)}>
              <Shuffle size={18} />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

function EpisodeProgress({
  item,
  open,
  onEpisodes,
}: {
  item: Extract<ShelfItem, { title: Title }>;
  open: () => void;
  onEpisodes: HubProps["onEpisodes"];
}) {
  const url = "/api/title/tmdb-tv-" + item.title.tmdbId + "/episodes";
  const [catalogue, setCatalogue] = useState<EpisodeCatalogue>(),
    [data, setData] = useState<EpisodeCatalogue>(),
    [error, setError] = useState(false);
  const season = catalogue && firstIncompleteSeason(catalogue.seasons, item.progress)?.number;
  useEffect(() => {
    const ac = new AbortController();
    cachedJSON<EpisodeCatalogue>(url, ac.signal)
      .then((d) => {
        if (!ac.signal.aborted) setCatalogue(d);
      })
      .catch(() => {
        if (!ac.signal.aborted) setError(true);
      });
    return () => ac.abort();
  }, [url]);
  useEffect(() => {
    if (!season) return;
    const ac = new AbortController();
    cachedJSON<EpisodeCatalogue>(url + "?season=" + season, ac.signal)
      .then((d) => {
        if (!ac.signal.aborted) {
          setData(d);
          setError(false);
        }
      })
      .catch(() => {
        if (!ac.signal.aborted) setError(true);
      });
    return () => ac.abort();
  }, [url, season]);
  const next =
    season && data?.season === season ? nextEpisode(data.episodes || [], season, item.progress) : null;
  const released = next && episodeReleased(next, localDay(new Date()));
  const runtime = next?.runtime || catalogue?.typicalRuntime;
  const text = next
    ? [
        "Season " + season,
        "Episode " + next.number,
        released
          ? runtime && runtime + " min"
          : next.airDate &&
            new Date(next.airDate + "T12:00:00").toLocaleDateString("en-GB", {
              day: "numeric",
              month: "short",
            }),
      ]
        .filter(Boolean)
        .join("  ·  ")
    : catalogue && allEpisodesWatched(catalogue.seasons, item.progress)
      ? "You're all caught up"
      : !error && (!catalogue || (season && data?.season !== season))
        ? "Finding your next episode…"
        : item.subtitle;
  return (
    <Progress
      item={item}
      open={open}
      text={text}
      label={released ? "Mark episode watched" : "View episodes"}
      run={() => {
        if (season && next && released) onEpisodes(item.title, season, [next.number], true);
        else open();
      }}
    />
  );
}
function Progress({
  item,
  open,
  text,
  label,
  run,
}: {
  item: ShelfItem;
  open: () => void;
  text: string;
  label: string;
  run: () => void;
}) {
  return (
    <>
      <div className="scene-progress" aria-live="polite">
        <button className={item.name.length > 18 ? "long" : ""} onClick={open}>
          {item.name}
        </button>
        <p>{text}</p>
      </div>
      <div className="scene-hero-actions">
        <button className="scene-primary" onClick={run}>
          {item.format === "game" ? (
            <Gamepad2 />
          ) : label.startsWith("Mark") ? (
            <Check size={22} strokeWidth={3} />
          ) : null}
          {label}
        </button>
        <button className="scene-ellipsis" onClick={open} aria-label={"More about " + item.name}>
          <Ellipsis size={25} strokeWidth={3} />
        </button>
      </div>
    </>
  );
}
type Props = HubProps & {
  today: string;
  items: ShelfItem[];
  onItem: (item: ShelfItem) => void;
  customise: () => void;
};
export default function SceneHome({
  library,
  items,
  onItem,
  today,
  onPick,
  actions,
  onEpisodes,
  notice,
  customise,
  search,
}: Props) {
  const [chosen, setChosen] = useState("");
  const { formats, shelf, hidden } = library.home;
  const entries = items.filter((item) => formats.includes(item.format));
  const ongoing = recentFirst(
    mixShelf(entries.filter((item) => item.group === "In progress")),
    library.history,
  );
  const waiting = useCaughtUp(ongoing, today);
  const progress = ongoing.filter((item) => !waiting.has(item.key));
  const list = progress.length
    ? progress
    : hidden.includes("watchlist")
      ? []
      : mixShelf(entries.filter((item) => item.group === "Saved")).slice(0, 10);
  const index = Math.max(
    0,
    list.findIndex((item) => item.key === chosen),
  );
  const current = list[index];
  const open = () => onItem(current);
  const spotlight = !hidden.includes("tonight") && formats.includes("movie") && actions.selected.length > 0;
  function primary() {
    if (current.format === "manga") {
      const { manga, progress } = current;
      const chapters =
        progress.status === "reading"
          ? Math.min(100000, Math.round((progress.chapters + 1) * 10) / 10)
          : progress.chapters;
      const complete = !!manga.chapters && chapters >= manga.chapters;
      if (library.updateManga(manga, { chapters, status: complete ? "completed" : "reading" }))
        notice(
          complete
            ? "Manga finished"
            : progress.status === "reading"
              ? "Chapter marked read"
              : "Added to reading",
        );
    } else if (current.format === "game" && current.status === "later") {
      if (library.setGameStatus(current.game.id, "playing", current.game)) notice("Added to playing");
    } else if (current.format === "movie") actions.onFeedback(current.title, "watched");
    else if (current.format === "series" && current.title.tmdbId && current.group === "Saved") {
      if (library.track(current.title, true)) notice("Series tracking started");
    } else open();
  }
  function subtitle(item: ShelfItem) {
    if (shelf !== "covers" || (item.format === "movie" && item.filmMinutes)) return item.subtitle;
    if (item.format === "game")
      return item.game.genre || (item.status === "playing" ? "Playing" : "Play later");
    if (item.format === "manga")
      return item.progress.chapters
        ? item.progress.chapters + (item.progress.chapters === 1 ? " chapter read" : " chapters read")
        : "On your reading list";
    return (
      [item.title.genres[0], item.title.runtime && item.title.runtime + " min"].filter(Boolean).join("  ·  ") ||
      "Saved for later"
    );
  }
  const heading = progress.length ? "Jump back in" : list.length ? "From your library" : "Find a favourite";
  const controls =
    current &&
    (current.format === "series" && current.title.tmdbId && current.progress ? (
      <EpisodeProgress key={current.key} item={current} onEpisodes={onEpisodes} open={open} />
    ) : (
      <Progress
        item={current}
        open={open}
        text={subtitle(current)}
        label={
          current.format === "movie"
            ? "Mark watched"
            : current.format === "series"
              ? current.title.tmdbId
                ? "Start watching"
                : "View series"
              : current.format === "game"
                ? current.status === "later"
                  ? "Start playing"
                  : "Update game status"
                : current.format === "manga" && current.progress.status === "reading"
                  ? "Mark chapter read"
                  : "Start reading"
        }
        run={primary}
      />
    ));
  const cinema = current && shelf === "covers";
  return (
    <div className={"scene-feature" + (spotlight ? " has-spotlight" : "") + (cinema ? " cinema-home" : "")}>
      {cinema ? (
        <CinemaShelf items={list} index={index} choose={setChosen} {...{ open, customise, heading }}>
          {controls}
        </CinemaShelf>
      ) : (
        <section className="scene-resume">
          <div className="scene-heading">
            <h1>{heading}</h1>
            <button aria-label="Customise home" onClick={customise}>
              <SlidersHorizontal size={26} />
            </button>
          </div>
          {current ? (
            <>
              <div className="scene-shelf-list">
                {list.map((item) => (
                  <ItemRow
                    key={item.key}
                    item={item}
                    selected={current.key === item.key}
                    click={() => setChosen(item.key)}
                  />
                ))}
              </div>
              {controls}
            </>
          ) : (
            <SceneState kind={waiting.size ? "finished" : "play"} title={waiting.size ? "You’re caught up" : "What’s first?"}
              action="Browse titles" onAction={search}>
              {waiting.size ? "Your series will return here when new episodes arrive."
                : "Save a title or start tracking one to see it here."}
            </SceneState>
          )}
        </section>
      )}
      {spotlight && (
        <Spotlight library={library} today={today} onPick={onPick} actions={actions} region={library.region} />
      )}
    </div>
  );
}
