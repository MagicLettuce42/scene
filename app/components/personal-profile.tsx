"use client";

import { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Film,
  Tv,
  BookOpen,
  Gamepad2,
  LockKeyhole,
  CalendarDays,
} from "lucide-react";
import { wrapped } from "../../lib/activity-history";
import { libraryItems, localDay } from "../../lib/scene-shelf";
import type { Title } from "../../lib/catalogue";
import { Cover, type HubProps } from "./scene-items";
import { Poster } from "./catalogue-cards";
import ProfileAvatar from "./profile-avatar";

type Props = {
  name: string;
  library: HubProps["library"];
  onOpen: (title: Title) => void;
};

export default function PersonalProfile({ name, library, onOpen }: Props) {
  const [offset, changeMonth] = useState(0);
  const [more, showMore] = useState(false);
  const { history, feedback, historyOff } = library;
  const today = localDay(new Date());
  const month = new Date(today.slice(0, 7) + "-01T12:00:00Z");
  month.setUTCMonth(month.getUTCMonth() + offset);
  const period = month.toISOString().slice(0, 7);
  const label = month.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  const first = history.map((m) => m.day).sort()[0];
  const { counts, days, top, activeDates: activity } = wrapped(history, period);
  const end = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0)).getUTCDate();
  const favourites = feedback.filter((f) => f.liked && !f.hidden).map((f) => f.title);
  const items = libraryItems(library);
  const most = top
    .map(([key, dates]) => ({ item: items.find((i) => i.key === key), days: dates.size }))
    .find((entry) => entry.item);
  const stats = [
    { Icon: Film, count: counts.films, text: "Films" },
    { Icon: Tv, count: counts.episodes, text: "Episodes" },
    { Icon: BookOpen, count: counts.chapters, text: "Chapters" },
    ...(library.gamingEnabled || counts.games
      ? [{ Icon: Gamepad2, count: counts.games, text: "Games finished" }]
      : []),
  ];
  return (
    <div className="personal-profile">
      <div className="profile-banner">
        <ProfileAvatar name={name} photo={library.avatar} />
        <div>
          <small>
            <LockKeyhole size={13} />
            Private profile
          </small>
          <strong>{name}</strong>
          <span>
            {items.length} {items.length === 1 ? "title" : "titles"} in your library
          </span>
        </div>
      </div>
      <section aria-label="Monthly highlights" className="profile-month">
        <div className="profile-line">
          <h3 aria-live="polite">{label}</h3>
          <button
            aria-label="Previous month"
            disabled={!first || period <= first.slice(0, 7)}
            onClick={() => changeMonth(offset - 1)}
          >
            <ChevronLeft size={19} />
          </button>
          <button aria-label="Next month" disabled={offset >= 0} onClick={() => changeMonth(offset + 1)}>
            <ChevronRight size={19} />
          </button>
        </div>
        {historyOff && <p>Activity history is paused. Your previous highlights are still here.</p>}
        {days > 0 ? (
          <>
            <div className="profile-stats">
              {stats.map(({ Icon, count, text }) => (
                <div key={text}>
                  <Icon size={19} />
                  <b>{count.toLocaleString("en-GB")}</b>
                  <span>{text}</span>
                </div>
              ))}
            </div>
            <div className="profile-activity">
              <span>
                <CalendarDays size={16} />
                {days} active {days === 1 ? "day" : "days"}
              </span>
              <div aria-hidden="true">
                {Array.from({ length: end }, (_, i) => {
                  const date = period + "-" + String(i + 1).padStart(2, "0");
                  return <i key={date} data-active={activity.has(date)} data-future={date > today} />;
                })}
              </div>
            </div>
            {most?.item && (
              <div className="profile-highlight">
                <span className="scene-thumbnail" aria-hidden="true">
                  <Cover item={most.item} />
                </span>
                <div>
                  <small>Monthly highlight</small>
                  <strong>{most.item.name}</strong>
                  <span>
                    Progress on {most.days} {most.days === 1 ? "day" : "days"}
                  </span>
                </div>
              </div>
            )}
          </>
        ) : (
          <p>
            {offset === 0 && !historyOff
              ? "Mark a film or episode watched, update a game or log a chapter to start your monthly highlights."
              : "No activity logged this month."}
          </p>
        )}
      </section>
      <section aria-label="Favourite titles" className="profile-likes">
        <div className="profile-line">
          <h3>Favourites</h3>
          {favourites.length > 4 && (
            <button aria-expanded={more} onClick={() => showMore(!more)}>
              {more ? "Show less" : "View all (" + favourites.length + ")"}
            </button>
          )}
        </div>
        {favourites.length ? (
          <div className="profile-art">
            {(more ? favourites : favourites.slice(0, 4)).map((title) => (
              <button key={title.id} onClick={() => onOpen(title)} aria-label={"Open " + title.name}>
                <span className="scene-thumbnail">
                  <Poster title={title} decorative />
                </span>
                <span>{title.name}</span>
              </button>
            ))}
          </div>
        ) : (
          <p>Like a film or TV series to add it to your favourites.</p>
        )}
      </section>
    </div>
  );
}
