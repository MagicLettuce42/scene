import { addDays, validCalendarDate } from "./episode-calendar";
import { titleKey, type projectLibrary } from "./library-state";
import type { ShelfItem } from "./scene-shelf";

export type SaveRecord = { savedOn?: string; snoozedUntil?: string };
export type SaveRecords = Record<string, SaveRecord>;
export const rescueAge = 90;
export const snoozeDays = 30;

type RescueLibrary = Pick<ReturnType<typeof projectLibrary>, "saveRecords" | "plans" | "feedback" | "progressEntries">;

export function rescueCandidates(items: ShelfItem[], library: RescueLibrary, today: string) {
  const { saveRecords: records, plans } = library;
  const excluded = new Set(library.feedback.filter(f => f.hidden || f.watched).map(f => "screen:" + titleKey(f.title)));
  for (const { title, progress } of library.progressEntries) {
    if (progress.tracking || Object.values(progress.episodes).some(s => Object.values(s).some(Boolean)))
      excluded.add("screen:" + titleKey(title));
  }
  const cutoff = addDays(today, -rescueAge);
  const planned = new Set(Object.keys(plans).map(key => key.replace(/:s\d+:e\d+$/, "")));
  const waiting: ShelfItem[] = [], undated: ShelfItem[] = [];
  for (const item of items) {
    if (item.group !== "Saved" || planned.has(item.key) || excluded.has(item.key)) continue;
    if (item.format === "manga" && (item.progress.status !== "planned" || item.progress.chapters || item.progress.volumes)) continue;
    if (item.format === "game" && !item.game.released) continue;
    const record = records[item.key];
    if (record?.snoozedUntil && validCalendarDate(record.snoozedUntil) && record.snoozedUntil > today) continue;
    const date = record?.savedOn;
    if (!date || !validCalendarDate(date) || date > today) undated.push(item);
    else if (date <= cutoff) waiting.push(item);
  }
  waiting.sort((a, b) => records[a.key].savedOn!.localeCompare(records[b.key].savedOn!));
  return { waiting, undated };
}
