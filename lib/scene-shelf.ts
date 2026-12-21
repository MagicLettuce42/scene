import { filmSummary } from "./film-progress";
import { type Title } from "./catalogue";
import { titleKey, type projectLibrary } from "./library-state";
import { games, type Game, type GameStatus } from "./gaming";
import { type MangaEntry } from "./manga-state";
import { type SeriesProgress } from "./episodes";

export type ShelfGroup = "In progress" | "Saved" | "Finished";
export type ShelfItem = {
  key: string;
  name: string;
  group: ShelfGroup;
  subtitle: string;
} & (
  | { format: "movie" | "series"; title: Title; progress?: SeriesProgress; filmMinutes?: number }
  | { format: "game"; game: Game; status: GameStatus }
  | ({ format: "manga" } & MangaEntry)
);

const localGames = new Map(games.map((game) => [game.id, game]));
export function libraryItems(library: ReturnType<typeof projectLibrary>) {
  const entries = new Map<string, ShelfItem>();
  function screen(title: Title, group: ShelfGroup, progress?: SeriesProgress) {
    const key = "screen:" + titleKey(title);
    const watched =
      progress &&
      Object.values(progress.episodes).reduce(
        (n, season) => n + Object.values(season).filter(Boolean).length,
        0,
      );
    const subtitle = watched
      ? watched + " episode" + (watched === 1 ? "" : "s") + " watched"
      : [title.kind === "movie" ? "Film" : "TV series", title.year].filter(Boolean).join(" · ");
    entries.set(key, { key, format: title.kind, title, name: title.name, group, subtitle, progress });
  }
  for (const { title, progress } of library.tracking) screen(title, "In progress", progress);
  for (const { title, place } of library.filmPlaces) {
    const key = "screen:" + titleKey(title);
    entries.set(key, { key, title, name: title.name, format: "movie", group: "In progress",
      filmMinutes: place.minutes, subtitle: filmSummary(place.minutes, title.runtime) });
  }
  for (const title of library.saved) if (!entries.has("screen:" + titleKey(title))) screen(title, "Saved");
  for (const feedback of library.feedback) if (feedback.watched) screen(feedback.title, "Finished");
  if (library.gamingEnabled)
    for (const [id, status] of Object.entries(library.games)) {
      const game = library.gameDetails[id] || localGames.get(id);
      if (!game) continue;
      const key = "game:" + id;
      entries.set(key, {
        key,
        format: "game",
        game,
        name: game.name,
        status,
        group: status === "playing" ? "In progress" : status === "finished" ? "Finished" : "Saved",
        subtitle: ["Game", game.genre].filter(Boolean).join(" · "),
      });
    }
  for (const { manga, progress } of Object.values(library.manga)) {
    if (progress.status === "dropped") continue;
    const key = "manga:" + manga.id;
    const group =
      progress.status === "reading" ? "In progress" : progress.status === "completed" ? "Finished" : "Saved";
    const subtitle =
      progress.status === "planned"
        ? "Manga · Want to read"
        : (progress.status === "paused" ? "On hold" : "Manga") +
          " · " +
          progress.chapters +
          " chapter" +
          (progress.chapters === 1 ? "" : "s") +
          " read";
    entries.set(key, { key, format: "manga", manga, name: manga.name, progress, group, subtitle });
  }
  return [...entries.values()];
}

// Preserve ordering within a format, while keeping the other formats within reach.
export function mixShelf(items: ShelfItem[]) {
  const groups = new Map<string, ShelfItem[]>();
  for (const item of items) {
    if (!groups.has(item.format)) groups.set(item.format, []);
    groups.get(item.format)!.push(item);
  }
  const mixed: ShelfItem[] = [];
  for (let i = 0; mixed.length < items.length; i++)
    for (const group of groups.values()) if (group[i]) mixed.push(group[i]);
  return mixed;
}
export function localDay(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
