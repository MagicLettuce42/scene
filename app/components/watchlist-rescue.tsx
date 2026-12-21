"use client";

import { serviceListing } from "../../lib/watchlist-availability";
import { useState } from "react";
import { AlarmClock, BookmarkMinus, CalendarPlus, ChevronDown, ChevronLeft, ChevronRight, History, RotateCcw } from "lucide-react";
import { addDays, validCalendarDate } from "../../lib/episode-calendar";
import { rescueAge, rescueCandidates, snoozeDays } from "../../lib/watchlist-rescue";
import type { ShelfItem } from "../../lib/scene-shelf";
import { Cover, type HubProps } from "./scene-items";
import { friendlyDate } from "./plan-date";

type Props = Pick<HubProps, "library" | "notice"> & {
  items: ShelfItem[];
  today: string;
  view: (item: ShelfItem) => void;
};

function info(item: ShelfItem, selected: string[]) {
  if (item.format === "game" || item.format === "manga") return item.subtitle;
  return [item.format === "movie" ? "Film" : "TV series", item.title.year,
    item.format === "movie" && item.title.runtime && item.title.runtime + " min",
    serviceListing(item.title, selected).service].filter(Boolean).join(" · ");
}

function RescuePick({ item, view, library, notice, today }: Omit<Props, "items"> & { item: ShelfItem }) {
  const [action, setAction] = useState<"plan" | "remove" | null>(null);
  const [day, setDay] = useState(today);
  const [failed, setFailed] = useState(false);
  const saved = library.saveRecords[item.key]?.savedOn;
  const days = saved && validCalendarDate(saved) && saved <= today ? (Date.parse(today) - Date.parse(saved)) / 86400000 : 0;
  const reveal = (next: typeof action) => { setAction(next); setFailed(false); };
  const finish = (ok: boolean, message: string) => {
    if (ok) notice(message);
    else setFailed(true);
  };
  function remove() {
    const removed = library.removeRescue(item, saved ?? null);
    finish(removed, item.name + " removed from Saved");
  }
  const until = addDays(today, snoozeDays);
  const validDay = validCalendarDate(day) && day >= today;
  return (
    <div className="rescue-pick">
      <button className="rescue-title" onClick={() => view(item)} aria-label={"Open " + item.name}>
        <span className="scene-thumbnail"><Cover item={item} priority /></span>
        <span aria-live="polite" aria-atomic="true">
          <small>{days ? "Saved " + days + " days ago" : "Save date unknown"}</small>
          <strong>{item.name}</strong>
          <span>{info(item, library.selected)}</span>
        </span>
        <ChevronRight size={18} />
      </button>
      {action === "plan" ? (
        <div className="rescue-confirm">
          <label>Plan for<input type="date" value={day} min={today} max="2100-12-31"
            onChange={e => setDay(e.target.value)} /></label>
          {!validDay && <small role="alert">Choose today or a later date.</small>}
          <button disabled={!validDay} onClick={() => finish(library.addPlans([{ key: item.key, date: day }]),
            item.name + " planned for " + friendlyDate(day))}>Add to calendar</button>
          <button onClick={() => reveal(null)}>Cancel</button>
        </div>
      ) : action === "remove" ? (
        <div className="rescue-confirm">
          <span>Remove {item.name} from Saved?</span>
          <button onClick={remove}>Remove from Saved</button>
          <button onClick={() => reveal(null)}>Cancel</button>
        </div>
      ) : (
        <div className="rescue-actions">
          <button onClick={() => reveal("plan")}><CalendarPlus size={17} />Plan</button>
          <button onClick={() => finish(library.snoozeRescue(item.key, until), "Snoozed until " + friendlyDate(until))}>
            <AlarmClock size={17} />Snooze {snoozeDays} days
          </button>
          <button onClick={() => reveal("remove")}><BookmarkMinus size={17} />Remove</button>
        </div>
      )}
      {failed && <small role="alert">Couldn’t update this title. Check your library and try again.</small>}
    </div>
  );
}

export default function WatchlistRescue({ items, library, today, notice, view }: Props) {
  const { waiting, undated } = rescueCandidates(items, library, today);
  const [expanded, expand] = useState(false);
  const [older, chooseOlder] = useState(true);
  const [index, setIndex] = useState(0);
  const list = older ? waiting : undated;
  const position = Math.min(index, Math.max(0, list.length - 1));
  const item = list[position];
  function select(dated: boolean) { chooseOlder(dated); setIndex(0); }
  if (!waiting.length && !undated.length && !expanded) return null;
  return (
    <section className="rescue" aria-label="Watchlist Rescue">
      <button className="rescue-toggle" aria-expanded={expanded} onClick={() => {
        if (!expanded) select(waiting.length > 0);
        expand(!expanded);
      }}>
        <History size={24} />
        <span><strong>Watchlist Rescue</strong>
          <small>{waiting.length ? waiting.length + (waiting.length === 1 ? " title" : " titles") + " saved for " + rescueAge + "+ days"
            : undated.length ? "Explore saves with no recorded date" : "You’re all caught up"}</small>
        </span>
        <ChevronDown size={20} />
      </button>
      {expanded && <div className="rescue-body">
        <div className="rescue-tabs" role="group" aria-label="Save date">
          <button aria-pressed={older} onClick={() => select(true)}>{rescueAge}+ days · {waiting.length}</button>
          <button aria-pressed={!older} onClick={() => select(false)}>Undated · {undated.length}</button>
        </div>
        {item ? (
          <>
            <RescuePick key={item.key} {...{ item, view, library, notice, today }} />
            {list.length > 1 && <div className="rescue-page">
              <button aria-label="Previous suggestion" onClick={() => setIndex((position + list.length - 1) % list.length)}><ChevronLeft size={20} /></button>
              <span>{position + 1} of {list.length}</span>
              <button aria-label="Next suggestion" onClick={() => setIndex((position + 1) % list.length)}><ChevronRight size={20} /></button>
            </div>}
          </>
        ) : <p role="status"><RotateCcw size={17} />{older ? "No more titles waiting 90 days or longer." : "No more undated saves."}</p>}
      </div>}
    </section>
  );
}
