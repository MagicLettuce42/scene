"use client";
import { serviceListing } from "../../lib/watchlist-availability";
import FilmProgress from "./film-progress";
import GameProgress from "./game-progress";
import ProgressNotes from "./progress-notes";
import { titleKey } from "../../lib/library-state";
import { SceneLoading, SceneState } from "./scene-state";
import { MediaDetailButton } from "./media-details";
import { GameGuideButton } from "./game-guide-access";
import EveningPlanner from "./evening-planner";
import CalendarWeek, { weekLabel } from "./calendar-week";
import { useReleaseDates } from "./use-release-dates";
import { type SceneUpdate } from "../../lib/updates";
import EntertainmentGoals, { GoalsShortcut } from "./entertainment-goals";
import Wrapped from "./wrapped";
import { recentFirst } from "../../lib/daily";
import Friends from "./friends";
import WatchlistRescue from "./watchlist-rescue";
import DoubleBill from "./double-bill";
import { useState, useEffect, useRef, type ReactNode } from "react";
import {
  Sparkles,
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
  LayoutGrid,
  List,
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
import { calendarFile, calendarPlans, episodeLabel, type CalendarPlan } from "../../lib/episode-plans";
import EpisodePlanner from "./episode-planner";
import LibraryCollections from "./library-collections";
import LibrarySearch from "./library-search";
import LibraryProgress from "./library-progress";
import { Skeletons } from "./catalogue-cards";
import { useSeriesSummaries } from "./resume-series";
import { findFeedback } from "../../lib/preferences";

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
function CalendarIdeas({
  items, library, stamp, today, choose, add, save, search,
}: Pick<HubProps, "library" | "search"> & {
  items: ShelfItem[];
  stamp: string;
  today: string;
  choose: (item: ShelfItem) => void;
  add: (day: string) => void;
  save: (item: ShelfItem, day: string) => void;
}) {
  // A plan is keyed by title. Never move an existing plan with a quick add.
  const episodePlans = new Set(calendarPlans(items, library.plans).filter(p => p.episode).map(p => p.item.key));
  const available = items.filter(item => {
    if (library.plans[item.key] || item.group === "Finished") return false;
    if (episodePlans.has(item.key)) return false;
    if (item.format === "game") return item.game.date ? item.game.date <= stamp : item.game.released;
    if (item.format === "manga") return item.progress.status !== "paused" && (!item.manga.startDate || item.manga.startDate <= stamp);
    return !findFeedback(library.feedback, item.title)?.hidden && serviceListing(item.title, library.selected, new Date(), library.region).service;
  });
  const candidates = [
    ...available.filter(item => item.group === "In progress"),
    ...available.filter(item => item.group === "Saved"),
  ];
  const summaries = useSeriesSummaries(candidates.slice(0, 3), today);
  const picks = candidates.filter(item => {
    const summary = summaries.get(item.key);
    return !summary?.complete && !(summary?.episode?.airDate && summary.episode.airDate > stamp);
  }).slice(0, 3);
  const hasLibrary = items.length > 0;
  return (
    <div className="calendar-ideas">
      <SceneState
        kind="calendar"
        eyebrow={(stamp === today ? "Today · " : "") + dateLabel(stamp)}
        title={stamp === today ? "Tonight is open" : "Plan your day"}
        action="Find a title"
        onAction={() => hasLibrary ? add(stamp) : search()}
      >
        {picks.length ? "Pick a saved title or find something new." :
          hasLibrary ? "Choose a title from your library for this date." : "Save a title to your library, then add it to your calendar."}
      </SceneState>
      {picks.length > 0 && (
        <section>
          <div className="scene-heading">
            <h2>From your library</h2>
            <button onClick={() => add(stamp)}>See all <ChevronRight size={16} /></button>
          </div>
          <div className="library-group">
            {picks.map(item => {
              const ep = summaries.get(item.key)?.episode;
              const service = "title" in item ? serviceListing(item.title, library.selected, new Date(), library.region).service : undefined;
              const sub = [ep && "S" + ep.season + " E" + ep.number, service].filter(Boolean).join(" · ");
              return (
                <div key={item.key} className="calendar-suggestion">
                  <ItemRow item={item} click={() => choose(item)} sub={sub} />
                  <button className="row-action" aria-label={"Add " + item.name + " to " + dateLabel(stamp)}
                    onClick={() => save(item, stamp)}><Plus size={17} />Add</button>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

function exportPlans(plans: CalendarPlan[]) {
  const url = URL.createObjectURL(new Blob([calendarFile(plans)], { type: "text/calendar;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "Scene-calendar.ics";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function Planner({
  library,
  actions,
  notice,
  items,
  search,
  save,
  choose,
  edit,
  add,
  episodes,
  upcoming,
  today,
}: Pick<HubProps, "library" | "search" | "notice" | "actions"> & {
  items: ShelfItem[];
  save: (item: ShelfItem, day: string) => void;
  choose: (item: ShelfItem) => void;
  edit: (plan: CalendarPlan) => void;
  add: (day: string) => void;
  episodes: () => void;
  upcoming: () => void;
  today: string;
}) {
  const { selected: services, plans } = library;
  const [offset, setOffset] = useState(0);
  const [planning, setPlanning] = useState(false);
  const [weekly, setWeekly] = useState(false);
  const day = (n: number) => {
    const d = new Date(today + "T12:00:00");
    d.setDate(d.getDate() + n);
    return d;
  };
  const stamp = localDay(day(offset));
  const start = localDay(day(Math.floor(offset / 7) * 7));
  const release = useReleaseDates(items, start, services);
  const scheduled = calendarPlans(items, plans);
  const now = scheduled.filter(plan => plan.date === stamp);
  const later = scheduled.filter(plan => plan.date > stamp && plan.date >= today);
  const missed = scheduled.filter(plan => plan.date < today && plan.date !== stamp && plan.item.group !== "Finished");
  const future = scheduled.filter(plan => plan.date >= today);
  const exportable = weekly
    ? scheduled.filter(plan => plan.date >= start && plan.date <= localDay(day(Math.floor(offset / 7) * 7 + 6)))
    : future;
  function rows(list: CalendarPlan[], withDate = true) {
    const nights = new Map<string, CalendarPlan[]>();
    for (const plan of list) {
      const key = plan.episode ? plan.item.key + ":" + plan.date : plan.key;
      if (!nights.has(key)) nights.set(key, []);
      nights.get(key)!.push(plan);
    }
    return [...nights.values()].map(group => {
      const [plan] = group;
      if (group.length === 1) return (
        <ItemRow key={plan.key} item={plan.item}
          sub={[plan.episode && episodeLabel(plan.episode), withDate && dateLabel(plan.date)].filter(Boolean).join(" · ")}
          click={() => edit(plan)} />
      );
      return (
        <div className="episode-evening" key={plan.key}>
          <span className="scene-thumbnail" aria-hidden="true"><Cover item={plan.item} /></span>
          <div>
            <strong>{plan.item.name}</strong>
            {withDate && <small>{dateLabel(plan.date)}</small>}
            <div>
              {group.map(p => <button key={p.key} aria-label={p.item.name + " · " + episodeLabel(p.episode!)}
                onClick={() => edit(p)}>{episodeLabel(p.episode!)}</button>)}
            </div>
          </div>
        </div>
      );
    });
  }
  const openDay = offset >= 0 && !now.length && !release.dates.some(d => d.date === stamp);
  if (planning) return (
    <EveningPlanner
      key={today}
      {...{library, items, scheduled, today}}
      start={start < today ? today : start}
      open={actions.onOpen}
      close={() => setPlanning(false)}
      saved={message => {
        setWeekly(true);
        setPlanning(false);
        if (start < today) setOffset(0);
        window.scrollTo(0, 0);
        notice(message);
      }}
    />
  );
  return (
    <section className="scene-panel calendar-panel">
      <div className="calendar-header">
        <h1>Calendar</h1>
        <div className="scene-segments" role="group" aria-label="Calendar view">
          <button aria-pressed={!weekly} onClick={()=>setWeekly(false)}>Day</button>
          <button aria-pressed={weekly} onClick={()=>setWeekly(true)}>Week</button>
        </div>
      </div>
      <button className="evening-trigger" onClick={() => setPlanning(true)}>
        <Sparkles size={21} />
        <span><strong>Plan my week</strong><small>Choose a finish time or catch up</small></span>
        <ChevronRight size={19}/>
      </button>
      <div className="scene-heading scene-month">
        <button aria-label="Previous week" onClick={() => setOffset(offset - 7)}>
          <ChevronLeft />
        </button>
        <h2 aria-live="polite">{weekly ? weekLabel(start) : day(offset).toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</h2>
        <button aria-label="Next week" onClick={() => setOffset(offset + 7)}>
          <ChevronRight />
        </button>
      </div>
      {weekly ? <CalendarWeek {...{library,items,scheduled,start,today,release,choose,edit,add}}/> : <>
      <div className="scene-week">
        {Array.from({ length: 7 }, (_, i) => {
          const n = Math.floor(offset / 7) * 7 + i,
            d = day(n),
            iso = localDay(d),
            hasRelease = release.dates.some((d) => d.date === iso),
            hasPlan = scheduled.some(plan => plan.date === iso),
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
      {!openDay && (
        <div className="scene-heading">
          <h2>{offset === 0 ? "Today" : dateLabel(stamp)}</h2>
          <button onClick={() => add(stamp)}><Plus size={18} />Add title</button>
        </div>
      )}
      {rows(now, false)}
      {(release.dates.length > 0 || release.busy || release.partial || release.more) && (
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
          {release.busy && !release.dates.length && <div className="loading-dates" aria-hidden="true"><span className="loading-shape" /><span className="loading-shape" /></div>}
          {release.busy && <div role="status"><SceneLoading label="Checking this week’s releases…" /></div>}
          {release.partial && <p>Some dates couldn’t be checked.</p>}
          {release.more && (
            <button className="text-button" onClick={release.more}>
              Check more tracked titles
            </button>
          )}
          {release.dates.length > 0 && <small>Release dates can change.</small>}
        </div>
      )}
      {openDay && !release.busy && <CalendarIdeas {...{ items, library, stamp, today, choose, add, save, search }} />}
      {missed.length > 0 && (
        <details className="missed-plans">
          <summary>Missed plans · {missed.length}</summary>
          <p>Choose a plan to move it to another day.</p>
          {rows(missed)}
        </details>
      )}
      {later.length > 0 && <h2 className="scene-later">Coming up</h2>}
      {rows(later)}
      </>}
      <div className="scene-tools">
        <button onClick={episodes}>
          <CalendarDays size={19} />
          Episode calendar
        </button>
        <button onClick={upcoming}>
          Upcoming releases
          <ChevronRight size={19} />
        </button>
        {exportable.length > 0 && <button onClick={() => exportPlans(exportable)}>
          {weekly ? "Export week (.ics)" : "Export plans (.ics)"}
        </button>}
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
  const [grid, setGrid] = useState(true);
  const [finding, setFinding] = useState(false);
  const [group, setGroup] = useState<ShelfGroup | "Collections">("In progress"),
    [sheet, setSheet] = useState<"goals" | "friends" | "wrapped" | "tune" | "item" | "picker" | "plan" | "episodes" | "edit-episode" | null>(null),
    [planKey, setPlanKey] = useState(""),
    [focus, setFocus] = useState(""),
    [date, setDate] = useState(""),
    [query, setQuery] = useState("");
  const [today, setToday] = useState(() => localDay(new Date()));
  useEffect(() => {
    const timer = setInterval(() => setToday(localDay(new Date())), 60000);
    return () => clearInterval(timer);
  }, []);
  const entry = items.find((item) => item.key === focus);
  const currentPlan = sheet === "edit-episode"
    ? calendarPlans(items, library.plans).find(plan => plan.key === planKey) : undefined;
  const selected = items.filter((item) => item.group === group);
  // A stored library stays usable while syncing. Only replace an unknown, empty view.
  const unresolved = !library.loaded && (surface === "library"
    ? group === "Collections" ? !library.collections.length : !selected.length
    : !items.length);
  const unavailable = library.status === "error" || library.status === "offline";
  const pending = unavailable ? (
    <SceneState kind="offline" title={library.status === "offline" ? "You’re offline" : "Your library couldn’t load"}
      action="Try again" onAction={library.syncNow}>
      {library.status === "offline" ? "Reconnect to check your library and plans." : "Try syncing again to get your titles and plans."}
    </SceneState>
  ) : (
    <Skeletons count={4} label={surface === "calendar" ? "Loading your calendar…" : "Loading your library…"} />
  );
  const suggestSaved = group === "In progress" && items.some(item => item.group === "Saved");
  const close = () => setSheet(null);
  function show(item: ShelfItem) {
    setFocus(item.key);
    setDate(library.plans[item.key] || today);
    setSheet("item");
  }
  function edit(plan: CalendarPlan) {
    if (plan.episode) {
      setPlanKey(plan.key);
      setDate(plan.date < today ? today : plan.date);
      setSheet("edit-episode");
    } else if (plan.date < today) {
      setFocus(plan.item.key);
      setDate(today);
      setSheet("plan");
    } else {
      show(plan.item);
    }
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
      notice(day ? item.name + " planned for " + dateLabel(day) : "Removed from calendar");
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
        <section className="scene-panel library-panel">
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
          {(!unresolved || items.length > 0) && <LibrarySearch items={items} active={finding} toggle={setFinding}
            gaming={library.gamingEnabled} view={view} cover={item => <Cover item={item}/>} />}
          {!finding && <>
          <div className="scene-segments" role="group" aria-label="Library view">
            {(["In progress", "Saved", "Finished", "Collections"] as const).map((g) => (
              <button key={g} aria-pressed={group === g} onClick={() => setGroup(g)}>
                {g}
              </button>
            ))}
          </div>
          {library.loaded && group === "In progress" &&
            <GoalsShortcut library={library} year={Number(today.slice(0, 4))} open={() => setSheet("goals")} />}
          {!unresolved && group === "Saved" && <WatchlistRescue items={selected} library={library} today={today} notice={notice} view={view} />}
          {!unresolved && group === "Saved" && <DoubleBill library={library} today={today} open={actions.onOpen} notice={notice} />}
          {unresolved ? pending : group === "Collections" ? (
            <LibraryCollections {...{ items, library, show, search, view }} />
          ) : selected.length > 0 && (
            <>
              <div className="library-arrange">
                <span>{selected.length} {selected.length === 1 ? "title" : "titles"}</span>
                <button title={grid ? "List view" : "Grid view"}
                  aria-label={grid ? "Show library as list" : "Show library as grid"}
                  onClick={() => setGrid(value => !value)}>
                  {grid ? <List size={21} /> : <LayoutGrid size={20} />}
                </button>
              </div>
              <LibraryProgress {...{ library, items, today, show, group, grid }} onEpisodes={props.onEpisodes}
                viewSaved={() => setGroup("Saved")} />
            </>
          )}
          {!unresolved && group !== "Collections" && !selected.length && (
            <SceneState
              key={group}
              kind={group === "Saved" ? "saved" : group === "Finished" ? "finished" : "play"}
              title={group === "Saved" ? "No saved titles" : group === "Finished" ? "Nothing finished yet" : "No titles in progress"}
              action={suggestSaved ? "View saved titles" : "Browse titles"}
              onAction={suggestSaved ? () => setGroup("Saved") : search}
            >
              {group === "Saved" ? "Use the bookmark on a title to save it for later."
                : group === "Finished" ? "Mark a title as finished to keep a record of it here."
                : suggestSaved ? "Pick something from your saved titles to get started."
                : library.gamingEnabled ? "Start a series, game or manga and pick up where you left off."
                : "Start a series or manga and pick up where you left off."}
            </SceneState>
          )}
          <div className="scene-tools">
            <button onClick={watchlist}>
              <ListVideo size={20} />
              Film &amp; TV watchlist
              <ChevronRight size={18} />
            </button>
          </div>
          </>}
        </section>
      ) : unresolved ? pending : surface === "calendar" ? (
        <Planner
          {...{ items, library, search, save, today, episodes, upcoming, edit, actions, notice }}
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
            library={library}
            open={(title) => {
              close();
              actions.onOpen(title);
            }}
          />
        </Sheet>
      )}
      {sheet === "goals" && (
        <Sheet title="Entertainment goals" close={close}>
          <EntertainmentGoals library={library} currentYear={Number(today.slice(0, 4))} />
        </Sheet>
      )}
      {sheet === "wrapped" && (
        <Sheet title="Scene Wrapped" close={close}>
          <Wrapped items={items} library={library} today={today} cover={item => <Cover item={item}/>} openGoals={() => setSheet("goals")} />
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
            <div key={item.key} className="plan-choice">
              <ItemRow
                item={item}
                click={() => save(item, date)}
                sub={library.plans[item.key] ? "Move from " + dateLabel(library.plans[item.key]) : undefined}
              />
              {item.format === "series" && !!item.title.tmdbId && item.group !== "Finished" && (
                <button className="text-button" aria-label={"Plan episodes of " + item.name}
                  onClick={() => {setFocus(item.key); setSheet("episodes");}}>Episodes</button>
              )}
            </div>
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
          {entry.format === "movie" && <FilmProgress library={library} title={entry.title} />}
          {entry.format === "game" && <GameProgress key={entry.key} game={entry.game} library={library} />}
          {entry.format !== "movie" && <ProgressNotes library={library} target={
            entry.format === "game" ? { kind: "game", id: entry.game.id }
              : entry.format === "manga" ? { kind: "chapter", id: entry.manga.id, read: entry.progress.chapters }
              : { kind: "episode", id: titleKey(entry.title), progress: entry.progress }
          } />}
          {"title" in entry ? (
            <button className="scene-primary" onClick={() => view(entry)}>
              View title & options
              <ChevronRight size={18} />
            </button>
          ) : (
            <>
              <p>{entry.format === "game" ? entry.game.summary : entry.manga.summary}</p>
              {entry.format === "game" && <GameGuideButton game={entry.game} />}
              <MediaDetailButton className="scene-row-link" item={entry.format === "game" ? entry.game : entry.manga}>
                More details
                <ChevronRight size={18} />
              </MediaDetailButton>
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
          {entry.format === "series" && !!entry.title.tmdbId && entry.group !== "Finished" && (
            <button className="scene-row-link" onClick={() => {setDate(today);setSheet("episodes");}}>
              <CalendarDays size={19} />Plan episodes
            </button>
          )}
          <button className="scene-row-link" onClick={() => setSheet("plan")}>
            <CalendarPlus size={19} />
            {library.plans[entry.key]
              ? "Change plan · " + dateLabel(library.plans[entry.key])
              : "Add to calendar"}
          </button>
        </Sheet>
      )}
      {sheet === "episodes" && entry?.format === "series" && (
        <Sheet title="Plan episodes" close={close}>
          <EpisodePlanner item={entry} today={today} date={date} plans={library.plans}
            save={dates => {
              if (!library.addPlans(dates)) return false;
              close();
              notice(dates.length + (dates.length === 1 ? " episode" : " episodes") + " added to calendar");
              return true;
            }} />
        </Sheet>
      )}
      {sheet === "edit-episode" && currentPlan?.episode && "title" in currentPlan.item && (
        <Sheet title={currentPlan.item.name} close={close}>
          <h3>{episodeLabel(currentPlan.episode)} · {dateLabel(currentPlan.date)}</h3>
          <label>Move to<input type="date" min={today} max="2100-12-31" value={date}
            onChange={e => setDate(e.target.value)} /></label>
          <button className="scene-primary" disabled={!date || date < today || date === currentPlan.date}
            onClick={() => {
              if (library.plan(planKey, date)) {close();notice("Episode moved to " + dateLabel(date));}
            }}>Update calendar</button>
          <button className="scene-row-link" onClick={() => {
            const {item, episode} = currentPlan;
            if ("title" in item && episode) {
              props.onEpisodes(item.title, episode.season, [episode.number], true);
              close();
            }
          }}>Mark watched</button>
          <button className="scene-row-link" onClick={() => {
            if (library.plan(planKey, null)) {close();notice("Removed from calendar");}
          }}>Remove from calendar</button>
        </Sheet>
      )}
      {sheet === "plan" && entry && (
        <Sheet title={entry.name} close={close}>
          <button className="scene-row-link" onClick={() => show(entry)}>
            Title &amp; progress <ChevronRight size={19}/>
          </button>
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
