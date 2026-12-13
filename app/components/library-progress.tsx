"use client";
import { useState } from "react";
import { Check, ChevronRight, Ellipsis } from "lucide-react";
import { validCalendarDate } from "../../lib/episode-calendar";
import { gamePlatforms, gamePlatformLabels } from "../../lib/gaming-state";
import { type ShelfItem } from "../../lib/scene-shelf";
import { Cover, ItemRow, serviceLabel, type HubProps } from "./scene-items";
import { useSeriesSummaries, type SeriesSummary } from "./resume-series";

type Props = Pick<HubProps, "library" | "onEpisodes"> & {
  items: ShelfItem[];
  today: string;
  show: (item: ShelfItem) => void;
  viewSaved: () => void;
};

function ProgressRow({ item, summary, today, library, onEpisodes, show }:
  Pick<Props, "today" | "library" | "onEpisodes" | "show"> & { item: ShelfItem; summary?: SeriesSummary }) {
  const episode = summary?.episode;
  let meta = item.subtitle;
  let detail = "";
  let progress: { value: number; total: number } | undefined;
  let mark: (() => void) | undefined;
  if (item.format === "series") {
    if (summary?.complete) meta = "All caught up";
    if (episode) {
      const { season, number, airDate, watched, total } = episode;
      const knownDate = airDate && validCalendarDate(airDate);
      const released = knownDate && airDate <= today;
      meta = (knownDate && !released ? "Coming up" : "Next") + " · S" + season + " E" + number;
      detail = watched + " of " + total + " this season";
      if (!knownDate) detail += " · Date unknown";
      else if (!released) detail += " · " + new Date(airDate + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" });
      progress = { value: watched, total };
      if (released) mark = () => onEpisodes(item.title, season, [number], true);
    }
  } else if (item.format === "game") {
    const chosen = gamePlatforms.filter(p => library.gamingPlatforms.includes(p.id) && item.game.platforms.includes(p.id));
    meta = chosen.map(p => p.label).join(" · ") || gamePlatformLabels(item.game).join(" · ") || item.game.genre;
    detail = "In progress";
  } else if (item.format === "manga") {
    const { chapters, volumes } = item.progress;
    const count = item.manga.chapters;
    meta = count && chapters <= count ? chapters + " of " + count + " chapters" : chapters + (chapters === 1 ? " chapter read" : " chapters read");
    detail = volumes ? volumes + (volumes === 1 ? " volume read" : " volumes read") : "Reading";
    if (count && chapters <= count) progress = { value: chapters, total: count };
  }

  return (
    <div className="progress-entry" data-format={item.format}>
      <button className="progress-info" onClick={() => show(item)}>
        <span className="scene-thumbnail"><Cover item={item} /></span>
        <span>
          <strong>{item.name}</strong>
          <span>{meta}</span>
          {progress && <span className="progress-track" aria-hidden="true">
            <span style={{ width: progress.value / progress.total * 100 + "%" }} />
          </span>}
          {detail && <small>{detail}</small>}
        </span>
        {item.format === "series" && !mark && <ChevronRight size={19} />}
      </button>
      {mark && episode ? (
        <button className="row-action" onClick={mark}
          aria-label={`Mark ${item.name}, season ${episode.season}, episode ${episode.number} watched`}>
          <Check size={20} /><span>Mark watched</span>
        </button>
      ) : (item.format === "manga" || item.format === "game") && (
        <button className="row-action" onClick={() => show(item)} aria-label={"Update " + item.name}>
          <Ellipsis size={20} /><span>Update</span>
        </button>
      )}
    </div>
  );
}

export default function LibraryProgress({ items, today, show, viewSaved, library, onEpisodes }: Props) {
  const [limit, setLimit] = useState(12);
  const active = items.filter(item => item.group === "In progress");
  const saved = items.filter(item => item.group === "Saved").slice(0, 3);
  const watching = active.filter(item => "title" in item);
  const summaries = useSeriesSummaries(watching, today, 0, limit);
  const sections = [
    { heading: "Watching", entries: watching.slice(0, limit) },
    { heading: "Playing", entries: active.filter(item => item.format === "game") },
    { heading: "Reading", entries: active.filter(item => item.format === "manga") },
  ];
  return (
    <div className="library-columns">
      <div>
        {sections.map(({ heading, entries }) => entries.length > 0 && (
          <section key={heading}>
            <div className="scene-heading"><h2>{heading}</h2></div>
            <div className="library-group">
              {entries.map(item => <ProgressRow key={item.key} summary={summaries.get(item.key)}
                {...{ item, today, show, library, onEpisodes }} />)}
            </div>
            {heading === "Watching" && watching.length > limit &&
              <button className="text-button" onClick={() => setLimit(n => n + 12)}>Show more series</button>}
          </section>
        ))}
      </div>
      {saved.length > 0 && <section className="saved-preview">
        <div className="scene-heading"><h2>Saved for later</h2>
          <button onClick={viewSaved}>View all<ChevronRight size={16} /></button>
        </div>
        <div className="library-group">
          {saved.map(item => <ItemRow key={item.key} item={item} click={() => show(item)}
            sub={"title" in item ? serviceLabel(item.title, library.selected) : undefined} />)}
        </div>
      </section>}
    </div>
  );
}
