import { episodeWatched, validEpisodeNumber, type SeriesProgress } from "./episodes";
import { isGameId } from "./gaming-state";

export const noteLength = 600;
export const checkpointLength = 60;
export const maxProgressNotes = 500;
export type NotePoint =
  | { kind: "episode"; id: string; season: number; episode: number }
  | { kind: "game"; id: string; checkpoint: string }
  | { kind: "chapter"; id: string; chapter: number };
export type NoteTarget =
  | { kind: "episode"; id: string; progress?: SeriesProgress }
  | { kind: "game"; id: string }
  | { kind: "chapter"; id: string; read: number };
export type ProgressNote = { point: NotePoint; text: string };
export type NoteChange = { type: "progress-note"; point: NotePoint; text: string | null };

export function cleanPoint(input: unknown): NotePoint | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const p = input as NotePoint;
  if (typeof p.id !== "string" || !/^[\w:-]{1,120}$/.test(p.id)) return null;
  if (p.kind === "episode" && Number.isInteger(p.season) && p.season >= 0 && p.season <= 1000 && validEpisodeNumber(p.episode))
    return { kind: p.kind, id: p.id, season: p.season, episode: p.episode };
  if (p.kind === "chapter" && /^kitsu-[1-9]\d{0,9}$/.test(p.id) && p.chapter > 0 && p.chapter <= 100000 &&
      typeof p.chapter === "number" && Number.isInteger(p.chapter * 10))
    return { kind: p.kind, id: p.id, chapter: p.chapter };
  if (p.kind === "game" && isGameId(p.id) && typeof p.checkpoint === "string" &&
      p.checkpoint.trim() && p.checkpoint.length <= checkpointLength)
    return { kind: p.kind, id: p.id, checkpoint: p.checkpoint.trim().replace(/\s+/g, " ") };
  return null;
}

export function cleanNoteChange(input: unknown): NoteChange | null {
  if (!input || typeof input !== "object") return null;
  const { point, text } = input as NoteChange;
  const place = cleanPoint(point);
  if (!place || (text !== null && (typeof text !== "string" || !text.trim() || text.length > noteLength))) return null;
  return { type: "progress-note", point: place, text: text === null ? null : text.trim() };
}

export function noteKey(p: NotePoint) {
  const position = p.kind === "episode" ? [p.season, p.episode]
    : p.kind === "game" ? p.checkpoint.toLowerCase() : p.chapter;
  return JSON.stringify([p.kind, p.id, position]);
}

export function positionLabel(p: NotePoint) {
  if (p.kind === "episode") return (p.season === 0 ? "Specials" : "Season " + p.season) + " · Episode " + p.episode;
  if (p.kind === "chapter") return "Chapter " + p.chapter;
  return p.checkpoint;
}

// The account owns this list. Keep text and checkpoint names off catalogue and shared title objects.
export function readProgressNotes(value: unknown): ProgressNote[] {
  if (!Array.isArray(value)) return [];
  const out: ProgressNote[] = [], seen = new Set<string>();
  for (const candidate of value.slice(0, maxProgressNotes)) {
    const change = cleanNoteChange(candidate);
    if (!change?.text) continue;
    const key = noteKey(change.point);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ point: change.point, text: change.text });
  }
  return out;
}

export function applyProgressNote(notes: ProgressNote[] | undefined, change: NoteChange) {
  const key = noteKey(change.point);
  const rest = readProgressNotes(notes).filter(n => noteKey(n.point) !== key);
  if (change.text === null) return rest;
  if (rest.length >= maxProgressNotes) throw Error("Delete an old progress note to make room.");
  return [{ point: change.point, text: change.text }, ...rest];
}

export function notesFor(target: NoteTarget, all: ProgressNote[]) {
  const notes = all.filter(n => n.point.kind === target.kind && n.point.id === target.id);
  // Most recently edited first, with the current chapter or latest unwatched episode promoted.
  const current = notes.findIndex(({ point }) => {
    if (point.kind === "chapter" && target.kind === "chapter") return point.chapter === target.read;
    if (point.kind === "episode" && target.kind === "episode")
      return !episodeWatched(target.progress, point.season, point.episode);
    return false;
  });
  if (current > 0) notes.unshift(...notes.splice(current, 1));
  return notes;
}
