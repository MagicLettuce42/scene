import { type Title } from "./catalogue";
import { type Game } from "./gaming-state";
import { type Manga } from "./manga-state";

export const franchises = [
  { name: "Resident Evil", art: "resident-evil-2.jpg", tone: "crimson" },
  { name: "Star Wars", art: "jedi-survivor.webp", tone: "azure" },
  { name: "Cyberpunk", art: "cyberpunk-2077.webp", tone: "gold" },
] as const;
export type Franchise = (typeof franchises)[number];
function normalise(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
export const franchiseFor = (query: string) => franchises.find((f) => normalise(query) === normalise(f.name));
export function matchesFranchise(franchise: Franchise, name: string) {
  // Search providers use fuzzy matching. Keep word boundaries for the narrower guide.
  const title = " " + normalise(name) + " ";
  if (franchise.name === "Cyberpunk")
    return / cyberpunk (2077|edgerunners) /.test(title) || title === " cyberpunk ";
  return (
    title.includes(" " + normalise(franchise.name) + " ") ||
    (franchise.name === "Resident Evil" && title.includes(" biohazard "))
  );
}

// Order by the beginning of each story. RE3 spans the events of RE2.
// https://game.capcom.com/residentevil/en/re-history.html
// https://www.japannakama.co.uk/gaming/resident-evil-games-in-order/
// The local catalogue lists HD editions and remakes. Use their UK/US years,
// except the explicitly named 2005 original. Other editions use the provider date.
const residentEvil: [string, number][] = [
  ["resident-evil-0", 2016],
  ["resident-evil-hd", 2015],
  ["resident-evil-3", 2020],
  ["resident-evil-2", 2019],
  ["resident-evil-4-2005", 2005],
  ["resident-evil-4", 2023],
  ["resident-evil-revelations", 2012],
  ["resident-evil-5", 2009],
  ["resident-evil-revelations-2", 2015],
  ["resident-evil-6", 2012],
  ["resident-evil-7", 2017],
  ["resident-evil-village", 2021],
  ["resident-evil-requiem", 2026],
];
const years = new Map([...residentEvil, ["jedi-survivor", 2023] as const, ["cyberpunk-2077", 2023] as const]);
export function gameYear(game: Game) {
  return Number(game.date?.slice(0, 4)) || years.get(game.id) || null;
}

export type GuideEntry = {
  key: string;
  name: string;
  year: number | null;
  detail: string;
  done: boolean;
  started: boolean;
  available: boolean;
} & (
  | { format: "movie" | "series"; title: Title }
  | { format: "game"; game: Game }
  | { format: "manga"; manga: Manga }
);

export function orderGuide(rows: GuideEntry[], mode: "release" | "story") {
  if (mode === "story") {
    const games = new Map(rows.filter((r) => r.format === "game").map((r) => [r.key, r]));
    return residentEvil.flatMap(([id]) => games.get("game:" + id) || []);
  }
  return [...rows].sort((a, b) => (a.year ?? Infinity) - (b.year ?? Infinity) || a.name.localeCompare(b.name));
}

export function guideProgress(rows: GuideEntry[]) {
  const finished = rows.filter((row) => row.done).length;
  const remaining = rows.filter((row) => !row.done && row.available);
  return {
    finished,
    percent: rows.length ? Math.round((100 * finished) / rows.length) : 0,
    next: remaining.find((row) => row.started) || remaining[0],
  };
}
