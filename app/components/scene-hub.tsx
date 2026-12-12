"use client";
import { useReleaseDates } from "./use-release-dates";
import { type SceneUpdate } from "../../lib/updates";
import Wrapped from "./wrapped";
import { recentFirst } from "../../lib/daily";
import Friends from "./friends";
import { useState, useEffect, useRef, type ReactNode } from "react";
import {
  ChartNoAxesColumn,
  UsersRound,
  Moon,
  Sun,
  ChevronLeft,
  ChevronRight,
  X,
  Plus,
  CalendarPlus,
  CalendarDays,
  ListVideo,
  ArrowUpRight,
  BookOpen,
  Film,
  Gamepad2,
  Tv,
} from "lucide-react";
import { libraryItems, localDay, type ShelfItem, type ShelfGroup } from "../../lib/scene-shelf";
import { gameStatuses } from "../../lib/gaming-state";
import { mangaStatuses } from "../../lib/manga-state";
import { shelfFormats, type HomePreferences } from "../../lib/home-preferences";
import { type Surface } from "./scene-navigation";
import SceneHome from "./scene-home";
import { Cover, ItemRow, type HubProps } from "./scene-items";

function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className="scene-sheet"
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div>
        <div className="scene-heading">
          <h2>{title}</h2>
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function ShelfSettings({
  home,
  change,
  gaming,
}: {
  home: HomePreferences;
  change: (v: Partial<HomePreferences>) => void;
  gaming: boolean;
}) {
  const { formats = [...shelfFormats], shelf = "covers" } = home;
  const choices = shelfFormats.filter((id) => id !== "game" || gaming);
  return (
    <div className="scene-tune">
      <div className="scene-segments" role="group" aria-label="Shelf style">
        {(["covers", "list"] as const).map((id) => (
          <button key={id} aria-pressed={shelf === id} onClick={() => change({ shelf: id })}>
            {id === "covers" ? "Covers" : "List"}
          </button>
        ))}
      </div>
      <h3 className="hero-setting-label">Title layout</h3>
      <div className="scene-segments" role="group" aria-label="Title layout">
        {(["cinema", "gallery", "quick"] as const).map((titleStyle, i) => (
          <button
            key={titleStyle}
            aria-pressed={home.titleStyle === titleStyle}
            onClick={() => change({ titleStyle })}
          >
            {["Cinema", "Gallery", "Quick view"][i]}
          </button>
        ))}
      </div>
      {choices.map((id) => {
        const Icon = { movie: Film, series: Tv, manga: BookOpen, game: Gamepad2 }[id];
        const enabled = formats.includes(id);
        return (
          <button
            key={id}
            role="switch"
            aria-checked={enabled}
            disabled={enabled && choices.filter((x) => formats.includes(x)).length === 1}
            onClick={() => change({ formats: enabled ? formats.filter((f) => f !== id) : [...formats, id] })}
          >
            <Icon size={21} />
            {{ movie: "Films", series: "TV series", game: "Games", manga: "Manga" }[id]}
            <span />
          </button>
        );
      })}
    </div>
  );
}
const dateLabel = (day: string) =>
  new Date(day + "T12:00:00").toLocaleDateString("en-GB", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
function Planner({
  services,
  items,
  plans,
  choose,
  add,
  episodes,
  upcoming,
  today,
}: {
  services: string[];
  items: ShelfItem[];
  plans: Record<string, string>;
  choose: (item: ShelfItem) => void;
  add: (day: string) => void;
  episodes: () => void;
  upcoming: () => void;
  today: string;
}) {
  const [offset, setOffset] = useState(0);
  const day = (n: number) => {
    const d = new Date(today + "T12:00:00");
    d.setDate(d.getDate() + n);
    return d;
  };
  const stamp = localDay(day(offset));
  const release = useReleaseDates(items, localDay(day(Math.floor(offset / 7) * 7)), services);
  const scheduled = items
    .filter((item) => plans[item.key])
    .sort((a, b) => plans[a.key].localeCompare(plans[b.key]));
  const now = scheduled.filter((item) => plans[item.key] === stamp),
    later = scheduled.filter((item) => plans[item.key] > stamp);
  return (
    <section className="scene-panel">
      <h1>Calendar</h1>
      <div className="scene-heading scene-month">
        <button aria-label="Previous week" onClick={() => setOffset(offset - 7)}>
          <ChevronLeft />
        </button>
        <h2>{day(offset).toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</h2>
        <button aria-label="Next week" onClick={() => setOffset(offset + 7)}>
          <ChevronRight />
        </button>
      </div>
      <div className="scene-week">
        {Array.from({ length: 7 }, (_, i) => {
          const n = Math.floor(offset / 7) * 7 + i,
            d = day(n),
            iso = localDay(d),
            hasRelease = release.dates.some((d) => d.date === iso),
            hasPlan = scheduled.some((item) => plans[item.key] === iso),
            hasPlans = hasRelease || hasPlan;
          return (
            <button
              key={iso}
              aria-pressed={n === offset}
              aria-label={dateLabel(iso) + (hasPlan ? ", planned" : "") + (hasRelease ? ", new release" : "")}
              onClick={() => setOffset(n)}
            >
              <small>{d.toLocaleDateString("en-GB", { weekday: "short" })}</small>
              <b>{d.getDate()}</b>
              <span data-plan={hasPlans} />
            </button>
          );
        })}
      </div>
      <div className="scene-heading">
        <h2>{offset === 0 ? "Today" : dateLabel(stamp)}</h2>
        <button onClick={() => add(stamp)}>
          <Plus size={18} />
          Add title
        </button>
      </div>
      {now.map((item) => (
        <ItemRow key={item.key} item={item} click={() => choose(item)} />
      ))}
      {!now.length && !release.dates.some((d) => d.date === stamp) && (
        <p>No plans yet. Add a title to this day.</p>
      )}
      <div className="release-diary">
        <h2>This week’s releases</h2>
        {release.dates.map((d) => {
          const item = items.find((i) => i.key === d.key);
          return (
            item && (
              <div key={d.key + d.date + d.label} data-today={d.date === stamp}>
                <ItemRow item={item} sub={dateLabel(d.date) + " · " + d.label} click={() => choose(item)} />
              </div>
            )
          );
        })}
        {release.busy ? (
          <p role="status">Checking this week’s releases…</p>
        ) : (
          !release.dates.length && <p>No dated releases for your library this week.</p>
        )}
        {release.partial && <p>Some dates couldn’t be checked.</p>}
        {release.more && (
          <button className="text-button" onClick={release.more}>
            Check more tracked titles
          </button>
        )}
        <small>
          Premieres, episodes, game and manga releases appear when dates are listed. Release dates can change.
        </small>
      </div>
      <h2 className="scene-later">Coming up</h2>
      {later.map((item) => (
        <ItemRow key={item.key} item={item} sub={dateLabel(plans[item.key])} click={() => choose(item)} />
      ))}
      {!later.length && <p>No later plans in your calendar.</p>}
      <div className="scene-tools">
        <button onClick={episodes}>
          <CalendarDays size={19} />
          Episode calendar
        </button>
        <button onClick={upcoming}>
          Upcoming releases
          <ChevronRight size={19} />
        </button>
        {offset !== 0 && <button onClick={() => setOffset(0)}>Back to today</button>}
      </div>
    </section>
  );
}

type Props = HubProps & {
  leaving: SceneUpdate[];
  readUpdate: (id: string) => void;
  surface: Surface;
  watchlist: () => void;
  episodes: () => void;
  upcoming: () => void;
  settings: () => void;
};
export default function SceneHub(props: Props) {
  const { library, surface, watchlist, episodes, upcoming, notice, actions, search, settings } = props;
  const items = recentFirst(libraryItems(library), library.history);
  const [group, setGroup] = useState<ShelfGroup>("In progress"),
    [sheet, setSheet] = useState<"friends" | "wrapped" | "tune" | "item" | "picker" | "plan" | null>(null),
    [focus, setFocus] = useState(""),
    [date, setDate] = useState(""),
    [query, setQuery] = useState("");
  const [today, setToday] = useState(() => localDay(new Date()));
  useEffect(() => {
    const timer = setInterval(() => setToday(localDay(new Date())), 60000);
    return () => clearInterval(timer);
  }, []);
  const entry = items.find((item) => item.key === focus);
  const selected = items.filter((item) => item.group === group);
  const close = () => setSheet(null);
  function show(item: ShelfItem) {
    setFocus(item.key);
    setDate(library.plans[item.key] || today);
    setSheet("item");
  }
  function view(item: ShelfItem) {
    if ("title" in item) {
      close();
      actions.onOpen(item.title);
    } else show(item);
  }
  function save(item: ShelfItem, day: string | null) {
    if (library.plan(item.key, day)) {
      close();
      notice(day ? "Planned for " + dateLabel(day) : "Removed from calendar");
    }
  }
  const matches =
    sheet === "picker"
      ? items.filter(
          (item) =>
            library.plans[item.key] !== date && item.name.toLowerCase().includes(query.toLowerCase().trim()),
        )
      : [];
  return (
    <div className="scene-hub">
      {!surface && props.leaving.length > 0 && (
        <button
          className="deadline-note"
          onClick={() => {
            const r = props.leaving[0];
            props.readUpdate(r.id);
            if (r.title) actions.onOpen(r.title);
          }}
        >
          <CalendarDays size={20} />
          <span>
            <strong>{props.leaving[0].name}</strong>
            {props.leaving[0].description}
          </span>
          <ChevronRight size={18} />
        </button>
      )}
      {surface === "library" ? (
        <section className="scene-panel">
          <div className="scene-heading library-title">
            <h1>Library</h1>
            <button className="wrapped-chip" onClick={() => setSheet("friends")}>
              <UsersRound size={18} />
              Friends
            </button>
            <button className="wrapped-chip" onClick={() => setSheet("wrapped")}>
              <ChartNoAxesColumn size={18} />
              Wrapped
            </button>
          </div>
          <div className="scene-segments" role="group" aria-label="Library view">
            {(["In progress", "Saved", "Finished"] as const).map((g) => (
              <button key={g} aria-pressed={group === g} onClick={() => setGroup(g)}>
                {g}
              </button>
            ))}
          </div>
          {selected.map((item) => (
            <ItemRow key={item.key} item={item} click={() => show(item)} />
          ))}
          {!selected.length && (
            <div className="scene-empty">
              <h2>
                {group === "Saved"
                  ? "No saved titles"
                  : group === "Finished"
                    ? "Nothing finished yet"
                    : "No titles in progress"}
              </h2>
              <button className="scene-primary" onClick={search}>
                Browse titles
              </button>
            </div>
          )}
          <div className="scene-tools">
            <button onClick={watchlist}>
              <ListVideo size={20} />
              Watchlist & collections
              <ChevronRight size={18} />
            </button>
          </div>
        </section>
      ) : surface === "calendar" ? (
        <Planner
          services={library.selected}
          {...{ items, plans: library.plans, today, episodes, upcoming }}
          choose={show}
          add={(d) => {
            setDate(d);
            setQuery("");
            setSheet("picker");
          }}
        />
      ) : (
        <SceneHome {...props} today={today} items={items} onItem={view} customise={() => setSheet("tune")} />
      )}
      {sheet === "friends" && (
        <Sheet title="Friends" close={close}>
          <Friends
            saved={library.saved}
            open={(title) => {
              close();
              actions.onOpen(title);
            }}
          />
        </Sheet>
      )}
      {sheet === "wrapped" && (
        <Sheet title="Scene Wrapped" close={close}>
          <Wrapped items={items} library={library} today={today} />
        </Sheet>
      )}
      {sheet === "tune" && (
        <Sheet title="Customise home" close={close}>
          <button
            className="scene-row-link"
            onClick={() => library.setTheme(library.theme === "midnight" ? "daylight" : "midnight")}
          >
            {library.theme === "midnight" ? <Sun size={19} /> : <Moon size={19} />}Switch to{" "}
            {library.theme === "midnight" ? "Daylight" : "Midnight"}
          </button>
          <p>Choose how your shelf and title pages look, and which formats appear on Home.</p>
          <ShelfSettings home={library.home} change={library.setHome} gaming={library.gamingEnabled} />
          <button
            className="scene-row-link"
            onClick={() => {
              close();
              settings();
            }}
          >
            More home settings
            <ChevronRight size={18} />
          </button>
          <button className="scene-primary" onClick={close}>
            Done
          </button>
        </Sheet>
      )}
      {sheet === "picker" && (
        <Sheet title={"Plan for " + dateLabel(date)} close={close}>
          <input
            type="search"
            placeholder="Search your library"
            aria-label="Search your library"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {matches.map((item) => (
            <ItemRow
              key={item.key}
              item={item}
              click={() => save(item, date)}
              sub={library.plans[item.key] ? "Move from " + dateLabel(library.plans[item.key]) : undefined}
            />
          ))}
          {!matches.length && <p>No matching titles to add. Save a title to your library first.</p>}
          <button
            className="scene-row-link"
            onClick={() => {
              close();
              search();
            }}
          >
            Browse titles
            <ChevronRight size={18} />
          </button>
        </Sheet>
      )}
      {sheet === "item" && entry && (
        <Sheet title={entry.name} close={close}>
          <div className="scene-overview">
            <span className="scene-thumbnail">
              <Cover item={entry} />
            </span>
            <div>
              <strong>{entry.subtitle}</strong>
              <p>{entry.group}</p>
            </div>
          </div>
          {"title" in entry ? (
            <button className="scene-primary" onClick={() => view(entry)}>
              View title & options
              <ChevronRight size={18} />
            </button>
          ) : (
            <>
              <p>{entry.format === "game" ? entry.game.summary : entry.manga.summary}</p>
              <a
                className="scene-row-link"
                href={
                  entry.format === "game"
                    ? entry.game.sourceUrl
                    : "https://kitsu.app/manga/" + entry.manga.slug
                }
                target="_blank"
                rel="noopener noreferrer"
              >
                More details
                <ArrowUpRight size={18} />
              </a>
              {entry.format === "game" ? (
                gameStatuses.map((s) => (
                  <button
                    key={s.id}
                    className="scene-row-link"
                    aria-pressed={entry.status === s.id}
                    onClick={() => {
                      if (library.setGameStatus(entry.game.id, s.id, entry.game)) {
                        close();
                        notice("Game status updated");
                      }
                    }}
                  >
                    {s.label}
                  </button>
                ))
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const data = new FormData(e.currentTarget);
                    if (
                      library.updateManga(entry.manga, {
                        status: data.get("status") as typeof entry.progress.status,
                        chapters: Number(data.get("chapters")),
                        volumes: Number(data.get("volumes")),
                      })
                    ) {
                      close();
                      notice("Reading progress updated");
                    }
                  }}
                >
                  <label>
                    Status
                    <select name="status" defaultValue={entry.progress.status}>
                      {mangaStatuses.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="scene-counts">
                    {(["chapters", "volumes"] as const).map((field) => (
                      <label key={field}>
                        {field === "chapters" ? "Chapters read" : "Volumes read"}
                        <input
                          name={field}
                          required
                          type="number"
                          step={field === "chapters" ? 0.1 : 1}
                          min={0}
                          max={100000}
                          defaultValue={entry.progress[field]}
                        />
                      </label>
                    ))}
                  </div>
                  <button className="scene-primary">Update progress</button>
                </form>
              )}
            </>
          )}
          <button className="scene-row-link" onClick={() => setSheet("plan")}>
            <CalendarPlus size={19} />
            {library.plans[entry.key]
              ? "Change plan · " + dateLabel(library.plans[entry.key])
              : "Add to calendar"}
          </button>
        </Sheet>
      )}
      {sheet === "plan" && entry && (
        <Sheet title={entry.name} close={close}>
          <label>
            Plan for
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <button className="scene-primary" disabled={!date} onClick={() => save(entry, date)}>
            {library.plans[entry.key] ? "Update calendar" : "Add to calendar"}
          </button>
          {library.plans[entry.key] && (
            <button className="scene-row-link" onClick={() => save(entry, null)}>
              Remove from calendar
            </button>
          )}
        </Sheet>
      )}
    </div>
  );
}
