import { addDays, validCalendarDate } from "./episode-calendar";
import { episodeWatched, validEpisodeNumber } from "./episodes";
import type { ShelfItem } from "./scene-shelf";

export type PlanDate = { key: string; date: string };
export type CalendarPlan = PlanDate & { item: ShelfItem; minutes?: number; episode?: { season: number; number: number } };

export const episodeKey = (key: string, season: number, number: number) => key + ":s" + season + ":e" + number;
export function calendarPlans(items: ShelfItem[], plans: Record<string, string>, lengths: Record<string, number> = {}): CalendarPlan[] {
  const titles = new Map(items.map((item) => [item.key, item]));
  const list: CalendarPlan[] = [];
  for (const [key, date] of Object.entries(plans)) {
    const length = lengths[key] ? { minutes: lengths[key] } : {};
    if (!validCalendarDate(date)) continue;
    const item = titles.get(key);
    if (item) {
      list.push({ item, key, date, ...length });
      continue;
    }
    const match = /^(screen:tmdb-series-\d+):s(\d+):e(\d+)$/.exec(key);
    if (!match) continue;
    const series = titles.get(match[1]),
      season = Number(match[2]),
      number = Number(match[3]);
    if (
      series?.format !== "series" ||
      series.group === "Finished" ||
      season < 1 ||
      season > 1000 ||
      !validEpisodeNumber(number) ||
      episodeWatched(series.progress, season, number)
    )
      continue;
    list.push({ item: series, key, date, ...length, episode: { season, number } });
  }
  return list.sort(
    (a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key, "en", { numeric: true }),
  );
}

export function episodeSchedule(
  key: string,
  season: number,
  numbers: number[],
  start: string,
  pace: number,
  finish?: string,
): PlanDate[] {
  if (
    !validCalendarDate(start) ||
    !numbers.length ||
    numbers.length > 100 ||
    !Number.isInteger(pace) ||
    pace < 1
  )
    return [];
  const sorted = [...new Set(numbers)].filter(validEpisodeNumber).sort((a, b) => a - b);
  if (finish !== undefined && (!validCalendarDate(finish) || finish < start)) return [];
  const nights = finish ? Math.min(sorted.length, 1 + (Date.parse(finish) - Date.parse(start)) / 86400000) : 0;
  // Spread a deadline evenly. Otherwise fill each night before moving on.
  const schedule = sorted.map((number, i) => ({
    key: episodeKey(key, season, number),
    date: addDays(start, Math.floor(nights ? (i * nights) / sorted.length : i / pace)),
  }));
  return schedule.every((p) => validCalendarDate(p.date)) ? schedule : [];
}

export const episodeLabel = ({ season, number }: NonNullable<CalendarPlan["episode"]>) =>
  "S" + season + " E" + number;

function foldLine(line: string) {
  const encoder = new TextEncoder();
  let width = 0,
    out = "";
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (width + size > 75) {
      out += "\r\n ";
      width = 1;
    }
    out += char;
    width += size;
  }
  return out;
}
export function calendarFile(list: CalendarPlan[], now = new Date()) {
  const stamp = now.toISOString().slice(0, 19).replace(/[-:]/g, "") + "Z";
  const value = (text: string) => text.replace(/[\\;,]/g, "\\$&").replace(/\r\n|\r|\n/g, "\\n");
  const day = (date: string) => date.replaceAll("-", "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Scene//Personal Calendar//EN",
    "CALSCALE:GREGORIAN",
  ];
  for (const { key, date, item, episode, minutes } of list) {
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + encodeURIComponent(key) + "@calendar.scene",
      "DTSTAMP:" + stamp,
      "DTSTART;VALUE=DATE:" + day(date),
      "DTEND;VALUE=DATE:" + day(addDays(date, 1)),
      "SUMMARY:" + value(item.name + (episode ? " · " + episodeLabel(episode) : "") + (minutes ? " · " + minutes + " min" : "")),
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    );
  }
  return [...lines, "END:VCALENDAR", ""].map(foldLine).join("\r\n");
}
