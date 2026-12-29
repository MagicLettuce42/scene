import { gamePlatforms, games, type Game, type GameCollection, type GamePlatform } from "./gaming";
import type { Manga, MangaCollection } from "./manga-state";

export type PickItem = Game | Manga;
export type SimilarPick = { key: string; item: PickItem; source: string; reason: string };

const editions = /\s+(?:(?:digital |game of the year |gold |deluxe |definitive |standard |complete |special |ultimate |hd |anniversary |collectors |enhanced |premium |launch )*edition|directors cut|remake|remaster(?:ed)?|hd remaster|original|classic|(?:19|20)\d{2})$/;
const baseName = (value: string) => {
  let key = value.replace(/[™®]/g, "").normalize("NFKD").toLowerCase().replace(/[\u0300-\u036f’'™®]/g,"")
    .replace(/[^a-z0-9]+/g, " ").trim();
  // Keep sequel numbers. A release year or edition suffix alone isn't a new recommendation.
  while (editions.test(key)) key = key.replace(editions, "");
  return key;
};
const gameKeys = (game: Game) => [game.name, ...(game.aliases || [])].map(baseName).filter(Boolean);
function genre(game: Game) {
  switch (game.genre.toLowerCase()) {
    case "role-playing (rpg)": return "role-playing";
    case "platform": return "platformer";
    case "other": return "";
    default: return game.genre.toLowerCase();
  }
}

// Start with one suggestion per source before offering a second from the same title.
function rotate(matches: SimilarPick[]) {
  const groups = new Map<string, SimilarPick[]>();
  for (const pick of matches) {
    const group = groups.get(pick.source) || [];
    group.push(pick);
    groups.set(pick.source, group);
  }
  const out: SimilarPick[] = [];
  for (let i = 0; out.length < matches.length && out.length < 3; i++) {
    for (const group of groups.values()) if (group[i]) out.push(group[i]);
  }
  return out.slice(0, 3);
}

export function gameShelf(enabled: boolean, platforms: GamePlatform[], collection: GameCollection,
  details: Record<string, Game>, dismissed: string[], personal: boolean) {
  const general: Game[] = [], matches: SimilarPick[] = [];
  if (!enabled) return { general, matches };
  const blocked = new Set<string>(), finished: Game[] = [];
  const sources = new Map(games.map(g => [g.id, g]));
  for (const [id, status] of Object.entries(collection)) {
    const game = sources.get(id) || details[id];
    if (!game) continue;
    for (const key of gameKeys(game)) blocked.add(key);
    if (personal && status === "finished" && genre(game)) finished.push(game);
  }
  for (const game of games) {
    if (dismissed.includes("game:" + game.id)) for (const key of gameKeys(game)) blocked.add(key);
  }
  const seen = new Set<string>();
  for (const item of games) {
    const available = item.platforms.filter(p => !platforms.length || platforms.includes(p));
    const keys = gameKeys(item);
    if (!available.length || collection[item.id] || keys.some(k => blocked.has(k))) continue;
    general.push(item);
    if (!item.released || keys.some(k => seen.has(k))) continue;
    for (const source of finished) {
      if (genre(item) !== genre(source)) continue;
      const platform = gamePlatforms.find(p => available.includes(p.id) && source.platforms.includes(p.id));
      if (!platform) continue;
      matches.push({ key: "game:" + item.id, item, source: source.name, reason: item.genre + " on " + platform.short });
      keys.forEach(k => seen.add(k));
      break;
    }
  }
  return { general: general.slice(0, 5), matches: rotate(matches) };
}

export function mangaShelf(items: Manga[], collection: MangaCollection, dismissed: string[], personal: boolean) {
  const general = items.filter(m => !collection[m.id] && !dismissed.includes("manga:" + m.id));
  const matches: SimilarPick[] = [];
  if (personal) {
    // An older save can use metadata already in the public batch. Never send a reading list to the provider.
    const byId = new Map(items.map(m => [m.id, m]));
    const sources = Object.values(collection).filter(e => e.progress.status === "completed")
      .map(({manga}) => ({ name: manga.name, genres: manga.genres || byId.get(manga.id)?.genres || [] }));
    for (const item of general) {
      let best: string[] = [], source = "";
      for (const other of sources) {
        const shared = (item.genres || []).filter(tag => other.genres.includes(tag));
        if (shared.length >= 2 && shared.length > best.length) {
          best = shared;
          source = other.name;
        }
      }
      if (source) matches.push({ key: "manga:" + item.id, item, source, reason: best.slice(0, 2).join(" · ") });
    }
  }
  return { general: general.slice(0, 5), matches: rotate(matches) };
}
