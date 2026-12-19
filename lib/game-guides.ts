import type { Game } from "./gaming-state";

// Public guide files are lazy-loaded. Only stable, bounded counters enter a private library.
// Keys are permanent. When adding entries, append new numbers and never reuse earlier ones.
export const guides = [{
  id: "gta-vi",
  name: "Grand Theft Auto VI",
  igdb: "https://www.igdb.com/games/grand-theft-auto-vi",
  preview: "scene-gta-vi",
  counts: { m: 91, s: 115, l: 9379, t: 55, x: 55 },
  goals: [
    100, 39, 22, 7, 35, 91, 8, 100000, 100000, 250000, 200000, 7, 18, 100, 33, 34, 18,
    125, 2, 79, 40, 13, 42, 4, 7, 3, 100, 42, 397, 80, 15, 277, 66, 255,
  ],
}] as const;
export type Guide = (typeof guides)[number];
export type GuideProgress = Record<string, number>;
export type GuideLibrary = Partial<Record<Guide["id"], GuideProgress>>;
export type GuideChange = {
  type: "guide-progress";
  guide: Guide["id"];
  values: GuideProgress;
  replace?: boolean;
};

export function guideForGame(game: Pick<Game, "id" | "source" | "sourceUrl">) {
  return guides.find(g => g.id === game.id ||
    (game.source === "igdb" && game.sourceUrl.replace(/\/$/, "") === g.igdb));
}

export function validProgress(guide: Guide, value: unknown): value is GuideProgress {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return Object.entries(value).every(([key, amount]) => {
    if (!/^[msltgx][1-9]\d{0,4}$/.test(key) || !Number.isSafeInteger(amount) || amount < 0) return false;
    const n = Number(key.slice(1));
    if (key[0] === "g") return n <= guide.goals.length && amount <= guide.goals[n - 1];
    return n <= guide.counts[key[0] as keyof Guide["counts"]] && amount <= 1;
  });
}

export function cleanGuideLibrary(source?: GuideLibrary): GuideLibrary {
  const result: GuideLibrary = {};
  for (const guide of guides) {
    const values = source?.[guide.id];
    if (validProgress(guide, values)) result[guide.id] = values;
  }
  return result;
}

export function applyGuideChange(previous: GuideLibrary, op: GuideChange): GuideLibrary {
  const guide = guides.find(g => g.id === op.guide);
  if (!guide || !validProgress(guide, op.values)) throw Error("Invalid guide update.");
  // Each normal edit patches just one key, so replay after a revision conflict preserves other ticks.
  const values: GuideProgress = op.replace ? {} : { ...previous[guide.id] };
  for (const [key, value] of Object.entries(op.values)) {
    if (value) values[key] = value;
    else delete values[key];
  }
  const result = { ...previous };
  if (Object.keys(values).length) result[guide.id] = values;
  else delete result[guide.id];
  return result;
}
