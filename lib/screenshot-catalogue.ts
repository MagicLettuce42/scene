import { sceneFetch } from "./auth/client";
import { titleForRegion, titles, type Title } from "./catalogue";
import { clientRegion } from "./region-client";
import { games, type Game, type GameSearchPage } from "./gaming";
import type { SearchPage } from "./search-client";

export type Item = Game | Title;
export const format = (item: Item) => "kind" in item ? item.kind === "movie" ? "Film" : "TV series" : "Game";
export const artwork = (item: Item) => "kind" in item ? item.poster : item.image;
export const metadata = (item: Item) => ("kind" in item
  ? [item.year, ...item.genres.slice(0, 2)]
  : [item.date?.slice(0,4), item.genre, item.edition]).filter(Boolean).join(" · ");
export function builtIn(id: string, gaming: boolean) {
  const title = titles.find(item => item.id === id);
  return title ? titleForRegion(title, clientRegion()) : gaming ? games.find(item => item.id === id) : undefined;
}
export const samples = [
  { name: "Film", src: "/posters/film-dune-2020.jpg" },
  { name: "TV series", src: "/posters/tv-44933.jpg" },
  { name: "Game", src: "/games/cyberpunk-2077.webp" },
];

// The user confirms the search text first. Use Scene's member-scoped catalogue
// routes without writing to recent searches or sending any image data.
export async function searchByName(text: string, gaming: boolean, signal: AbortSignal) {
  const query = encodeURIComponent(text.trim());
  const region = clientRegion();
  const get = async <T,>(path: string): Promise<T> => {
    const result = await sceneFetch(path, { signal, cache: "no-store" });
    if (!result.ok) throw Error("Search unavailable");
    return result.json();
  };
  const [screen, play] = await Promise.allSettled([
    get<SearchPage>("/api/search?suggest=1&q=" + query),
    gaming ? get<GameSearchPage>("/api/games?q=" + query) : Promise.resolve(null),
  ]);
  signal.throwIfAborted();
  if (region !== clientRegion()) throw Error("Region changed");
  const video = screen.status === "fulfilled" ? screen.value : null;
  const gamesPage = play.status === "fulfilled" ? play.value : null;
  if (!video && !gamesPage) throw Error("Catalogue unavailable");
  const items: Item[] = [...(video?.titles ?? []), ...(gamesPage?.games ?? [])];
  const normalize = (s: string) => s.normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const key = normalize(text);
  const rank = (item: Item) => {
    const name = normalize(item.name);
    return name === key ? 0 : name.startsWith(key) ? 1 : 2;
  };
  const ordered = [...new Map(items.map(t => [t.id, t])).values()].sort((a, b) => rank(a) - rank(b));
  const warnings = [
    !video || video.message || (video as { mode?: string }).mode === "limited" ? "Film and TV results may be limited." : "",
    gaming && gamesPage?.mode !== "igdb" ? "Wider games search is unavailable." : "",
  ];
  return { items: ordered, notice: warnings.filter(Boolean).join(" ") };
}

const providerId = /^(?:tmdb-(?:movie|tv)|igdb)-[1-9]\d{0,9}$/;

// Saved titles can retain an older local key after their TMDB ID is known.
// Keep the local key for opening and saving. Only send the provider ID.
export function stillId(item: Item) {
  if (providerId.test(item.id)) return item.id;
  if ("kind" in item && item.tmdbId) {
    const id = "tmdb-" + (item.kind === "movie" ? "movie" : "tv") + "-" + item.tmdbId;
    if (providerId.test(id)) return id;
  }
  return null;
}

// Mix the available formats so the first comparison can include games even
// when someone has a long film watchlist.
export function candidates(screen: Title[], play: Game[], gaming: boolean): Item[] {
  const groups: Item[][] = [screen.filter(t => t.kind === "movie"), screen.filter(t => t.kind === "series")];
  if (gaming) groups.push(play);
  const items = new Map<string, Item>();
  const length = Math.max(...groups.map(group => group.length));
  for (let i = 0; i < length; i++) {
    for (const group of groups) {
      const item = group[i];
      const id = item && stillId(item);
      if (id && !items.has(id)) items.set(id, item);
    }
  }
  return Array.from(items.values());
}

export async function popularCandidates(gaming: boolean, signal: AbortSignal) {
  const response = await sceneFetch("/api/search/popular?gaming=" + (gaming ? 1 : 0), { signal });
  if (!response.ok) throw Error("Popular titles unavailable");
  const result = await response.json() as { titles: Title[]; games: Game[] };
  return candidates(result.titles, result.games, gaming);
}
