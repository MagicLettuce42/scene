import { gamePlatformLabels, gamePlatforms, isGameId, type Game } from "./gaming-state";

export type GameStats = { minutes?: number; percent?: number; platform?: string };
export type GameStatsById = Record<string, GameStats>;
export type StatPatch = { [K in keyof GameStats]?: GameStats[K] | null };
export type GameProgressChange = { type: "game-progress"; id: string; fields: StatPatch };
export const maxHours = 99999;
const keys = ["minutes", "percent", "platform"] as const;

function validFields(input: unknown, patch: boolean): input is StatPatch {
  if (!input || typeof input !== "object" || Array.isArray(input)) return false;
  const entries = Object.entries(input);
  return entries.length > 0 && entries.every(([key, value]) => {
    if (!keys.some(k => k === key)) return false;
    if (patch && value === null) return true;
    if (key === "platform") return typeof value === "string" && value.trim() === value &&
      value.length > 0 && value.length <= 60 && !/\p{Cc}/u.test(value);
    return Number.isSafeInteger(value) && value >= 0 &&
      value <= (key === "minutes" ? maxHours * 60 + 59 : 100);
  });
}

export function gameProgressChange(id: string, fields: unknown): GameProgressChange | null {
  return isGameId(id) && validFields(fields, true) ? { type: "game-progress", id, fields } : null;
}

export function readGameProgress(value: unknown): GameStatsById {
  const result: GameStatsById = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return result;
  for (const [id, entry] of Object.entries(value).slice(0, 500)) {
    if (isGameId(id) && validFields(entry, false)) result[id] = entry as GameStats;
  }
  return result;
}

// Send only the fields a player edited. A replay after a revision conflict preserves other edits.
export function progressDiff(before: GameStats, after: GameStats): StatPatch {
  return Object.fromEntries(keys.filter(key => before[key] !== after[key]).map(key => [key, after[key] ?? null]));
}

export function applyGameProgress(previous: GameStatsById | undefined, { id, fields }: GameProgressChange) {
  const result = readGameProgress(previous);
  const next = { ...result[id], ...fields };
  for (const key of keys) if (next[key] === null) delete next[key];
  if (!Object.keys(next).length) delete result[id];
  else {
    if (!result[id] && Object.keys(result).length >= 500) throw Error("You can track progress for up to 500 games.");
    if (!validFields(next, false)) throw Error("Check the progress values and try again.");
    result[id] = next as GameStats;
  }
  return result;
}

export function platformChoices(game: Game, saved?: string) {
  const labels = gamePlatformLabels(game);
  return [...new Set([...(labels.length ? labels : gamePlatforms.map(p => p.short)), ...(saved ? [saved] : [])])];
}

export function playTime(minutes: number) {
  const hours = Math.floor(minutes / 60), rest = minutes % 60;
  return [hours || !rest ? hours + "h" : "", rest ? rest + "m" : ""].filter(Boolean).join(" ");
}

export function gameProgressLabel(stats?: GameStats) {
  if (!stats) return "";
  return [stats.percent != null && stats.percent + "%", stats.minutes != null && playTime(stats.minutes),
    stats.platform].filter(Boolean).join(" · ");
}
