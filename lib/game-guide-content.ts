import { validProgress, type Guide, type GuideProgress } from "./game-guides";

export type Section = "story" | "side" | "locations" | "goals" | "trophy";
export type Entry = {
  id: string;
  key: string;
  section: Section;
  name: string;
  filter: string;
  url?: string;
  second?: string;
  hint?: string;
  info?: string;
  n?: number;
  chapter?: number;
  steps?: string[];
  zone?: string;
  who?: string;
  group?: string;
  hidden?: boolean;
  score?: number;
  max?: number;
  target?: number;
  area?: string;
  ref?: string;
  x?: number;
  y?: number;
};
export type GuideData = {
  version: number;
  entries: Entry[];
  categories: {key: string; name: string}[];
  tips: {name: string; hint: string; url: string}[];
  links: Record<string, string>;
  credits: string;
};
export type Pin = [string, string, string, number, number, string, string, string, string, string];

// Use distinct keys for each console, even for awards with identical requirements.
export function xboxEntries(data: GuideData): Entry[] {
  return data.entries.map(entry => {
    if (entry.section !== "trophy") return entry;
    const key = "x" + entry.key.slice(1);
    return {
      ...entry, key, id: key, filter: entry.score + "G", url: data.links.xbox,
      // Use the platform-neutral unlock requirement instead of PlayStation controller prompts.
      hint: entry.key === "t1" ? "Earn the other 54 achievements. This final award is worth 0G." : undefined,
    };
  });
}

export function locations(rows: Pin[], categories: GuideData["categories"]): Entry[] {
  const names = new Map(categories.map(c => [c.key, c.name]));
  return rows.map(([key, code, kind, x, y, name, zone, hint, type, edition]) => ({
    key, id: "pin-" + code, section: "locations", name, x, y, hint, zone, area: kind,
    filter: names.get(kind) || kind, info: [type, edition, code].filter(Boolean).join(" · "),
    url: "https://gta6.fbritoferreira.com/?id=" + encodeURIComponent(code),
  }));
}

export const complete = (entry: Entry, values: GuideProgress) => (values[entry.key] || 0) >= (entry.target || 1);

export function locked(entry: Entry, next?: Entry) {
  if (entry.section === "trophy") return entry.hidden;
  if (!next) return false;
  if (entry.section === "story") return (entry.n || 0) > (next.n || 0);
  if (entry.section === "side") return (entry.chapter || 0) > (next.chapter || 0);
  return false;
}
export function heading(entry: Entry, hidden: boolean) {
  if (!hidden) return entry.name;
  if (entry.section === "story") return "Mission " + entry.n;
  if (entry.section === "trophy") return (entry.key.startsWith("x") ? "Hidden achievement " : "Hidden trophy ") + entry.key.slice(1);
  return "Hidden side job " + entry.key.slice(1);
}

export function searchable(text: string) {
  return text.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

export function matches(entry: Entry, words: string[], hidden: boolean, safe: boolean) {
  const parts = [heading(entry, hidden), entry.filter, entry.section, entry.n ? "Mission " + entry.n : ""];
  if (!hidden) {
    parts.push(entry.zone || "", entry.who || "", entry.group || "", entry.info || "");
    if (!safe || entry.section === "locations") parts.push(entry.hint || "", entry.steps?.join(" ") || "");
  }
  const text = searchable(parts.join(" "));
  return words.every(w => text.includes(w));
}

// The standalone preview used public content IDs. Imports never accept HTML, links or account metadata.
export function readProgress(guide: Guide, entries: Entry[], raw: string): GuideProgress {
  const file = JSON.parse(raw);
  if (file?.game !== guide.preview || !file.progress || typeof file.progress !== "object" ||
      Array.isArray(file.progress)) throw Error("Invalid progress file");
  if (file.version === 3 && validProgress(guide, file.progress)) return file.progress;
  if (file.version !== 2) throw Error("Unsupported progress version");
  const byId = new Map(entries.map(e => [e.id, e]));
  const values: GuideProgress = {};
  for (const [id, value] of Object.entries(file.progress)) {
    const entry = byId.get(id);
    if (!entry || id === "finish") throw Error("Unknown entry");
    if (entry.section === "goals" && typeof value === "number") values[entry.key] = value;
    else if (entry.section !== "goals" && typeof value === "boolean") values[entry.key] = Number(value);
    else throw Error("Invalid progress value");
  }
  if (!validProgress(guide, values)) throw Error("Invalid progress");
  return values;
}
