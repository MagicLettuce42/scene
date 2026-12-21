import { serviceListing } from "./watchlist-availability";
import type { Region } from "./region";
import { gamePlatforms, isGamePlatform, type GamePlatform } from "./gaming-state";
import type { ShelfItem } from "./scene-shelf";

export type SmartRules = {
  format: ShelfItem["format"] | "all";
  stage: "any" | "saved" | "active" | "finished" | "paused";
  minutes?: number;
  onServices?: true;
  genre?: string;
  platform?: GamePlatform;
};

export const formatNames = { all: "All formats", movie: "Films", series: "TV", game: "Games", manga: "Manga" };
const singular = { movie: "Film", series: "TV", game: "Game", manga: "Manga" };
export const durations = [60, 75, 90, 105, 120, 150, 180];
export function stagesFor(format: SmartRules["format"]) {
  return {
    any: "Any status",
    saved: ({ all: "Saved", movie: "Unwatched", series: "To watch", game: "Play later", manga: "Want to read" })[format],
    ...(format !== "movie" && { active: ({ all: "In progress", series: "Watching", game: "Playing", manga: "Reading" })[format] }),
    ...(format === "manga" && { paused: "On hold" }),
    finished: format === "movie" || format === "series" ? "Watched" : "Finished",
  };
}

// Reject unsupported combinations instead of silently broadening a saved filter.
export function validRules(value: unknown): value is SmartRules {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const v = value as SmartRules;
  if (Object.keys(v).some(k => !["format", "stage", "minutes", "genre", "onServices", "platform"].includes(k))) return false;
  if (typeof v.format !== "string" || !Object.hasOwn(formatNames, v.format) ||
      typeof v.stage !== "string" || !Object.hasOwn(stagesFor(v.format), v.stage)) return false;
  if (v.minutes !== undefined && (v.format !== "movie" || !durations.includes(v.minutes))) return false;
  if (v.platform !== undefined && (v.format !== "game" || !isGamePlatform(v.platform))) return false;
  if (v.onServices !== undefined && (v.onServices !== true || !["movie", "series"].includes(v.format))) return false;
  return v.genre === undefined || (["movie", "series", "game"].includes(v.format) &&
    typeof v.genre === "string" && v.genre.length > 0 && v.genre.length <= 80 && v.genre.trim() === v.genre);
}

export function genresFor(item: ShelfItem) {
  if (item.format === "manga") return [];
  if (item.format === "game") return [item.game.genre];
  return item.title.genres;
}

const platformName = (id: GamePlatform) => gamePlatforms.find(p => p.id === id)?.short;
export function describeRules(rules: SmartRules) {
  return [formatNames[rules.format], rules.stage !== "any" && stagesFor(rules.format)[rules.stage],
    rules.genre, rules.minutes && "Up to " + rules.minutes + " min", rules.platform && platformName(rules.platform),
    rules.onServices && "My services"].filter(Boolean).join(" · ");
}

// Use the same region-projected items as Library. Never store the matching title IDs.
export function collectionMatch(item: ShelfItem, rules: SmartRules, selected: string[], now = new Date(), region?: Region) {
  if (rules.format !== "all" && item.format !== rules.format) return null;
  const paused = item.format === "manga" && item.progress.status === "paused";
  const stage = item.group === "Finished" ? "finished" : item.group === "In progress" ? "active"
    : paused && rules.format === "manga" ? "paused" : "saved";
  if (rules.stage !== "any" && rules.stage !== stage) return null;
  const reason = [singular[item.format], paused ? "On hold" : stagesFor(item.format)[stage] || item.group];
  if (rules.genre) {
    if (!genresFor(item).includes(rules.genre)) return null;
    reason.push(rules.genre);
  }
  if (rules.minutes) {
    if (item.format !== "movie" || !item.title.runtime || item.title.runtime < 1 || item.title.runtime > rules.minutes) return null;
    reason.push(item.title.runtime + " min");
  }
  if (rules.onServices) {
    if (item.format !== "movie" && item.format !== "series") return null;
    if (!selected.length) return null;
    const listing = serviceListing(item.title, selected, now, region);
    if (listing.status === "unchecked") return { pending: true as const };
    if (!listing.service) return null;
    reason.push(listing.service);
  }
  if (rules.platform) {
    if (item.format !== "game" || !item.game.platforms.includes(rules.platform)) return null;
    reason.push(platformName(rules.platform)!);
  }
  return { pending: false as const, reason: reason.join(" · ") };
}

export function matchReason(item: ShelfItem, rules: SmartRules, selected: string[], now = new Date(), region?: Region) {
  const result = collectionMatch(item, rules, selected, now, region);
  return result && !result.pending ? result.reason : null;
}
