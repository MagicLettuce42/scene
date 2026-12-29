import type { Title } from "./catalogue";

// A single private, manual position per film, kept off catalogue and shared title objects.
export type FilmPlace = { minutes: number; note?: string };
export type FilmPlaceChange = { type: "film-place"; title: Title; place: FilmPlace | null };
export const maxFilmMinutes = 99 * 60 + 59;
export const maxFilmNote = 600;

export function readFilmPlace(value: unknown): FilmPlace | null {
  if (typeof value !== "object" || !value || Array.isArray(value)) return null;
  const { minutes, note } = value as FilmPlace;
  if (!Number.isSafeInteger(minutes) || minutes < 1 || minutes > maxFilmMinutes ||
      (note !== undefined && (typeof note !== "string" || note.length > maxFilmNote))) return null;
  return { minutes, ...(note?.trim() && { note: note.trim() }) };
}

export function filmTime(minutes: number) {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return h ? h + "h" + (m ? " " + String(m).padStart(2, "0") + "m" : "") : m + " min";
}

// Keep a saved position even if the provider later changes or omits the runtime.
export function remainingFilmTime(minutes: number, runtime: number | null | undefined) {
  return runtime && Number.isSafeInteger(runtime) && runtime > minutes ? runtime - minutes : null;
}
export function filmSummary(minutes: number, runtime: number | null | undefined) {
  const left = remainingFilmTime(minutes, runtime);
  return "Paused at " + filmTime(minutes) + (left ? " · " + filmTime(left) + " left" : "");
}
