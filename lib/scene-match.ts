import { sameTitle, titleForRegion, type Title } from "./catalogue";
import { canSchedule, eveningDays } from "./evening-plans";
import { titleKey, type LibraryDocument, type LibraryOperation } from "./library-state";
import { localDay } from "./scene-shelf";
import { resolveRegion } from "./region";
import type { SharedItem } from "./shared-lists";

// Use the shared vote order only to seed the draw. All three decisions are local.
export function matchPool(ranked: SharedItem[]) {
  const pool: SharedItem[] = [];
  for (const item of ranked) {
    if (!pool.some(other => item.key === other.key || sameTitle(item.title, other.title))) pool.push(item);
  }
  return pool;
}

export function matchPair(draw: SharedItem[], picks: SharedItem[]): SharedItem[] {
  if (draw.length !== 4) return [];
  if (!picks.length) return [draw[0], draw[3]];
  if (picks.length === 1) return [draw[1], draw[2]];
  if (picks.length === 2) return [...picks];
  return [];
}

export function winnerPlan(doc: LibraryDocument, winner: Title, now = new Date()) {
  const current = Object.values(doc.entries).find(entry => sameTitle(entry.title, winner));
  const title = current?.title || titleForRegion(winner, resolveRegion(doc.preferences?.region));
  const key = "screen:" + titleKey(title);
  const plans = doc.preferences?.plans || {};
  const today = localDay(now);
  const booked = plans[key] || Object.entries(plans)
    .filter(([k]) => k.startsWith(key + ":s"))
    .map(([, day]) => day).sort()[0];
  return {
    key, title, today, booked, hidden: !!current?.hidden,
    needsSave: !(current?.saved || current?.watched || current?.progress?.tracking),
    days: eveningDays(today, today, plans),
  };
}

// A calendar entry must refer to a title on the member's own shelf. Save it
// in the same revision-checked write when they explicitly choose Save & plan.
export function winnerChanges(doc: LibraryDocument, winner: Title, date: string, now = new Date()) {
  const { key, title, booked, hidden, days, needsSave } = winnerPlan(doc, winner, now);
  if (hidden || booked || !days.some(day => day.date === date && !day.busy) ||
      !canSchedule(doc.preferences?.plans || {}, [{ key, date, previous: null }]))
    throw Error("Check your calendar and choose a free evening.");
  const operations: LibraryOperation[] = [];
  if (needsSave) operations.push({ type: "title", title, fields: { saved: true } });
  operations.push({ type: "plan", key, date });
  return operations;
}
