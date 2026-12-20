"use client";

import { useState, type ReactNode } from "react";
import { BookOpen, CalendarDays, Check, ChevronRight, Clapperboard, Film, Gamepad2, Newspaper, RefreshCw, Tv } from "lucide-react";
import { addDays } from "../../lib/episode-calendar";
import type { Digest, DigestEntry } from "../../lib/weekly-digest";

const stats = {
  films: { one: "film", many: "films", icon: Film },
  episodes: { one: "episode", many: "episodes", icon: Tv },
  series: { one: "series finished", many: "series finished", icon: Clapperboard },
  games: { one: "game finished", many: "games finished", icon: Gamepad2 },
  chapters: { one: "chapter", many: "chapters", icon: BookOpen },
};
const date = (day: string) => new Date(day + "T12:00:00Z").toLocaleDateString("en-GB",
  { day: "numeric", month: "short", timeZone: "UTC" });
function dayLabel(day: string, today: string) {
  return day === today ? "Today" : day === addDays(today, 1) ? "Tomorrow" : date(day);
}

export function DigestSwitch({ enabled, toggle }: { enabled: boolean; toggle: (on: boolean) => boolean }) {
  const [error, setError] = useState(false);
  return <div className="wd-option">
    <button type="button" role="switch" aria-checked={enabled} aria-label="Weekly digest"
      onClick={() => setError(!toggle(!enabled))}>
      <Newspaper size={21} aria-hidden="true" />
      <span><strong>Weekly digest</strong><small>{enabled ? "In Scene only · No emails or push alerts"
        : "Turn on to see releases, episodes and activity in Updates."}</small></span>
      <i aria-hidden="true"><b>{enabled && <Check size={13} />}</b></i>
    </button>
    {error && <span role="alert">Couldn’t save this setting. Please try again.</span>}
  </div>;
}

function Artwork({ row }: { row: DigestEntry }) {
  const [failed, setFailed] = useState(false);
  const item = row.item;
  const src = item?.format === "game" ? item.game.image :
    item?.format === "manga" ? item.manga.poster : row.title?.poster;
  const Icon = item?.format === "game" ? Gamepad2 : item?.format === "manga" ? BookOpen :
    row.title?.kind === "series" ? Tv : Film;
  return src && !failed
    // eslint-disable-next-line @next/next/no-img-element -- Scene serves small catalogue covers directly from each provider.
    ? <img src={src} loading="lazy" alt="" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
    : <Icon size={21} aria-hidden="true" />;
}

type LinkRenderer = (row: DigestEntry, content: ReactNode) => ReactNode;

function DigestList({ title, rows, today, renderLink }: {
  title: string; rows: DigestEntry[]; today: string; renderLink: LinkRenderer;
}) {
  const [expanded, expand] = useState(false);
  if (!rows.length) return null;
  return <section className="wd-list" aria-label={title}>
    <h4>{title}</h4>
    {rows.slice(0, expanded ? rows.length : 4).map(row =>
      <div key={row.id} className="wd-line">
        {renderLink(row, <>
          <span className="wd-cover"><Artwork row={row} /></span>
          <span className="wd-copy">
            <time dateTime={row.date}>{dayLabel(row.date, today)}</time>
            <strong>{row.name}</strong>
            <span>{row.details.join(" · ")}</span>
          </span>
          <ChevronRight size={17} aria-hidden="true" />
        </>)}
      </div>)}
    {rows.length > 4 && <button type="button" className="wd-action" aria-expanded={expanded}
      onClick={() => expand(!expanded)}>{expanded ? "Show fewer" : "Show " + (rows.length - 4) + " more"}</button>}
  </section>;
}

type Props = {
  digest: Digest;
  busy?: boolean;
  partial?: boolean;
  more?: (() => void) | null;
  refresh?: () => void;
  renderLink: LinkRenderer;
};

export function DigestView({ digest, busy, partial, more, refresh, renderLink }: Props) {
  const { from, today, to, counts, upcoming, recent, empty, hasActivity, historyOff } = digest;
  const covers = [...upcoming, ...recent].filter(row => row.title?.poster ||
    row.item?.format === "game" || row.item?.format === "manga").slice(0, 3);
  return <div className="wd-content">
    {!empty && <>
      <div className="wd-hero">
        <div className="wd-title">
          <div><small><CalendarDays size={15} aria-hidden="true" />{date(today)} – {date(to)}</small>
            <h3>Your week in Scene</h3>
          </div>
          <span className="wd-stack" aria-hidden="true">
            {covers.length ? covers.map(row => <span key={row.id}><Artwork row={row} /></span>) : <Newspaper size={42} />}
          </span>
        </div>
        {hasActivity && <section className="wd-recap" aria-label="Your activity">
          <span>Activity · {date(from)} – {date(today)}</span>
          <div>
            {(Object.keys(stats) as (keyof typeof stats)[]).map(key => {
              const n = counts[key], { one, many, icon: Icon } = stats[key];
              return n > 0 ? <div key={key} className="wd-stat">
                <span><Icon size={16} aria-hidden="true" />{n.toLocaleString("en-GB")}</span>{n === 1 ? one : many}
              </div> : null;
            })}
          </div>
        </section>}
      </div>
      <DigestList title="Next 7 days" rows={upcoming} today={today} renderLink={renderLink} />
      <DigestList title="Recent updates" rows={recent} today={today} renderLink={renderLink} />
    </>}
    {busy && <div role="status">Checking dates and updates…</div>}
    {!busy && partial && <div role="status">Some dates or updates couldn’t load. Refresh to try again.</div>}
    {!busy && empty && !partial && !more && <div role="status">No highlights this week. Your digest will appear here when there’s something to show.</div>}
    {historyOff && <div>Activity history is paused. Your personal totals are hidden.</div>}
    {more && <button type="button" className="wd-action" disabled={busy} onClick={more}>Check more series and manga</button>}
    {(upcoming.length + recent.length > 0) && <div>Dates can change. Check the title for current availability.</div>}
    {refresh && <button type="button" className="wd-action" disabled={busy} onClick={refresh}>
      <RefreshCw size={15} aria-hidden="true" />Refresh digest</button>}
  </div>;
}
