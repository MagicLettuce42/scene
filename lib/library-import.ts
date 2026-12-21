import { sameTitle, type Title } from "./catalogue";
import type { LibraryEntry, LibraryOperation } from "./library-state";

export const importPageSize = 25;
export const importMaxBytes = 5 * 1024 * 1024;
export type Destination = "saved" | "watched";
export type ExportRow = { name: string; kind: Title["kind"]; year: number | null; imdbId?: string };
export type ExportList = {
  source: "Letterboxd" | "IMDb";
  destination: Destination;
  rows: ExportRow[];
  duplicates: number;
  skipped: number;
};

// CSV quotes can span lines and contain commas or escaped quotes. Only keep
// the identity columns after parsing. Never use links or descriptions as input.
function* csv(text: string) {
  let record: string[] = [], field = "", quoted = false, closed = false;
  const invalid = () => Error("This CSV has broken quotes. Try a fresh export.");
  for (let i = 0; i <= text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === undefined) throw invalid();
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') { field += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (c === "," || c === "\n" || c === "\r" || c === undefined) {
      record.push(field.trim());
      field = "";
      closed = false;
      if (record.length > 100) throw Error("Too many columns. Choose a Letterboxd or IMDb CSV.");
      if (c !== ",") {
        if (record.some(Boolean)) yield record;
        record = [];
        if (c === "\r" && text[i + 1] === "\n") i++;
      }
    } else if (c === '"') {
      if (field || closed) throw invalid();
      quoted = true;
    } else if (!closed) field += c;
    else if (c !== " " && c !== "\t") throw invalid();
    if (field.length > 200000) throw Error("A field is too long. Try a watchlist or watched CSV.");
  }
}

const normal = (value: string) => value.normalize("NFC").toLowerCase()
  .replace(/[’‘]/g, "'").replace(/[–—]/g, "-").replace(/\s+/g, " ").trim();

export function readExport(name: string, text: string): ExportList {
  const invalid = "Choose a Letterboxd watchlist, watched or diary CSV, or an IMDb watchlist or ratings CSV.";
  if (!/\.csv$/i.test(name) || text.includes("\0")) throw Error(invalid);
  const records = csv(text.replace(/^\uFEFF/, ""));
  const first = records.next();
  const header = Array.isArray(first.value) ? first.value.map(normal) : null;
  if (!header) throw Error(invalid);
  const has = (...fields: string[]) => fields.every(k => header.includes(k));
  const imdb = has("const", "title", "title type", "year");
  if (!imdb && !has("name", "year", "letterboxd uri")) throw Error(invalid);
  // Recent IMDb lists may also contain Your Rating and Date Rated.
  const watched = imdb
    ? has("your rating", "date rated") && !header.includes("position") && !header.includes("created")
    : has("watched date") || /^(watched|diary|ratings)(?:[ (.\-_]|$)/i.test(name);
  const result: ExportList = {
    source: imdb ? "IMDb" : "Letterboxd", destination: watched ? "watched" : "saved",
    rows: [], skipped: 0, duplicates: 0,
  };
  const seen = new Set<string>();
  let count = 0;
  for (const row of records) {
    if (++count > 10000) throw Error("Choose a CSV with 10,000 rows or fewer.");
    const value = (field: string) => row[header.indexOf(field)] || "";
    const name = value(imdb ? "title" : "name").replace(/\s+/g, " ").trim();
    const type = imdb ? normal(value("title type")).replace(/[- ]/g, "") : "movie";
    const kind = ["movie", "tvmovie", "short", "tvshort", "feature", "video", "tvspecial"].includes(type)
      ? "movie" : ["tvseries", "tvminiseries", "miniseries"].includes(type) ? "series" : null;
    const imdbId = imdb ? value("const").toLowerCase() : undefined;
    const year = /^(18|19|20|21)\d\d$/.test(value("year")) ? Number(value("year")) : null;
    if (!kind || !name || name.length > 250 || row.length !== header.length ||
        (imdb && !/^tt\d{5,12}$/.test(imdbId || ""))) {
      result.skipped++;
      continue;
    }
    const key = imdbId || value("letterboxd uri") || JSON.stringify([normal(name), year]);
    if (seen.has(key)) { result.duplicates++; continue; }
    seen.add(key);
    result.rows.push({ name, year, kind, imdbId });
  }
  if (!result.rows.length) throw Error("No supported titles found. Choose a CSV with films or TV series.");
  return result;
}

export type Match = {
  row: ExportRow; options: Title[]; choice?: Title; selected: boolean;
  failed?: boolean; allowExisting?: boolean;
};
export function matchExport(row: ExportRow, titles: Title[], entries: LibraryEntry[]): Match {
  const options = titles.filter(t => t.kind === row.kind);
  const exact = options.filter(t => row.imdbId && t.imdbId
    ? row.imdbId === t.imdbId
    : row.year && t.year === row.year && normal(t.name) === normal(row.name));
  const verified = exact.filter(t => row.imdbId && t.imdbId === row.imdbId);
  const choice = verified.length === 1 ? verified[0] : exact.length === 1 ? exact[0] : undefined;
  return { row, options, choice, selected: !!choice && !entries.some(e => sameTitle(e.title, choice)) };
}

export function importConflict(entry: LibraryEntry, field: Destination) {
  if (entry.hidden) return "Hidden in Scene";
  if (field === "watched" && entry.filmPlace) return "Film in progress";
  if (entry[field] === true) return field === "saved" ? "Already saved" : "Already watched";
  if (entry[field] === false) return "Keeping your Scene choice";
  return "";
}

export function reviewImport(matches: Match[], entries: LibraryEntry[], field: Destination) {
  const selected: Title[] = [];
  const rows = matches.map(match => {
    const title = match.choice;
    const current = title && entries.find(e => sameTitle(e.title, title));
    const duplicate = title && selected.some(t => sameTitle(t, title));
    const blocked = duplicate ? "Duplicate selection" : current ? importConflict(current, field) : "";
    const checked = !!title && !blocked && match.selected && (!current || !!match.allowExisting);
    if (checked) selected.push(title);
    return { ...match, current, blocked, checked };
  });
  const additions = rows.filter(m => m.checked && !m.current).length;
  return { rows, selected, additions, remaining: Math.max(0, 1500 - entries.length) };
}

export function importChanges(titles: Title[], entries: LibraryEntry[], field: Destination): LibraryOperation[] {
  if (!titles.length || titles.length > importPageSize) throw Error("Review the selected titles.");
  const operations: LibraryOperation[] = [];
  for (const title of titles) {
    const old = entries.find(e => sameTitle(e.title, title));
    if ((old && importConflict(old, field)) || operations.some(op => op.type === "title" && sameTitle(op.title, title)))
      throw Error("Your library changed. Check the selected titles again.");
    operations.push({ type: "title", title: old?.title || title, fields: { [field]: true }, import: true });
  }
  return operations;
}
