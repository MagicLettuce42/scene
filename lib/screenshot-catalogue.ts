import { compareFrames, readFrame, type Reference } from "./screenshot-match";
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

// Download bounded public thumbnails into the browser. Only a catalogue ID
// goes to the reference endpoint, and only after the user submits a query.
export async function compareResults(grid: Uint8Array, items: Item[], signal: AbortSignal) {
  const candidates = items.filter(t => /^(?:tmdb-(?:movie|tv)|igdb)-[1-9]\d{0,9}$/.test(t.id)).slice(0, 3);
  if (!candidates.length) return null;
  const reader = new AbortController();
  const stop = () => reader.abort();
  signal.throwIfAborted();
  signal.addEventListener("abort", stop, { once: true });
  const timer = setTimeout(stop, 4500);
  const refs: Reference[] = [];
  const allowed = /^https:\/\/(?:image\.tmdb\.org\/t\/p\/w(?:185|300)|images\.igdb\.com\/igdb\/image\/upload\/t_(?:cover_big|screenshot_med))\/[A-Za-z0-9_-]{1,110}\.jpg$/;
  const queue: { id: string; src: string }[] = [];
  try {
    const params = new URLSearchParams();
    for (const t of candidates) {
      params.append("id", t.id);
      const poster = artwork(t)?.replace("/t/p/w500/", "/t/p/w185/");
      const backdrop = "kind" in t && t.backdrop?.replace("/t/p/w780/", "/t/p/w300/");
      for (const src of [poster, backdrop]) if (src && allowed.test(src)) queue.push({ id: t.id, src });
    }
    const found = await sceneFetch("/api/search/frames?" + params, { signal: reader.signal })
      .then(async r => r.ok ? (await r.json() as { frames?: Record<string, string[]> }).frames : null).catch(() => null);
    for (const { id } of candidates) {
      for (const src of (found?.[id] || []).slice(0,4)) {
        if (allowed.test(src) && !queue.some(entry => entry.id === id && entry.src === src)) queue.push({ id, src });
      }
    }
    // Keep mobile decode and network concurrency low, including for remakes.
    async function compareNext() {
      while (queue.length && !reader.signal.aborted) {
        const row = queue.shift()!;
        try {
          const response = await fetch(row.src, { signal: reader.signal, redirect: "error", credentials: "omit", referrerPolicy: "no-referrer" });
          if (!response.ok || Number(response.headers.get("content-length")) > 750000) continue;
          const blob = await response.blob();
          if (blob.size > 750000 || reader.signal.aborted) continue;
          const sample = await readFrame(new File([blob], "art"));
          refs.push({ ...row, grid: sample.grid });
        } catch { /* Missing or CORS-restricted artwork leaves the text result intact. */ }
      }
    }
    await Promise.all([compareNext(), compareNext(), compareNext()]);
    return compareFrames(grid, refs);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
  }
}
