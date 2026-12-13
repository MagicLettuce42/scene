import { sameTitle, type Title } from "./catalogue";
import { titleKey } from "./library-state";
import { findFeedback, type Feedback } from "./preferences";
import { matchedServices } from "./subscriptions";
import type { Region } from "./region";

export const intervalMinutes = 10;
export const planKey = (title: Title) => "screen:" + titleKey(title);
export function planFor(title: Title, plans: Record<string, string>) {
  const key = planKey(title);
  if (plans[key]) return { date: plans[key], episodes: false };
  if (title.kind === "series") {
    const dates = Object.keys(plans)
      .filter((k) => k.startsWith(key + ":s"))
      .map((k) => plans[k])
      .sort();
    if (dates.length) return { date: dates[0], episodes: true };
  }
}

type Film = { title: Title; minutes: number; providers: string[] };
export function availableFilms(library: {
  selected: string[];
  region: Region;
  saved: Title[];
  plans: Record<string, string>;
  feedback: Feedback[];
}) {
  const films: Film[] = [];
  for (const title of library.saved) {
    if (
      title.kind !== "movie" ||
      !title.runtime ||
      title.runtime <= 0 ||
      !Number.isSafeInteger(title.runtime) ||
      planFor(title, library.plans)
    )
      continue;
    const flags = findFeedback(library.feedback, title);
    if (flags?.watched || flags?.hidden) continue;
    const providers = matchedServices(title, library.region, library.selected);
    if (providers.length && !films.some((f) => sameTitle(f.title, title)))
      films.push({ title, minutes: title.runtime, providers });
  }
  return films.sort((a, b) => a.minutes - b.minutes);
}

// Sorted runtimes let us count all possible pairs in one pass, without building a list of pairs.
export function doubleBill(films: Film[], limit: number, index: number) {
  const ranges: { left: number; right: number }[] = [];
  let count = 0,
    right = films.length - 1;
  for (let left = 0; left < right; left++) {
    while (right > left && limit && films[left].minutes + intervalMinutes + films[right].minutes > limit)
      right--;
    if (right <= left) break;
    ranges.push({ left, right });
    count += right - left;
  }
  if (!count) return null;
  // Interleave the first and second halves so "Another pair" changes both
  // films more often, while still visiting every combination before repeating.
  const turn = index % count;
  let offset = Math.floor(turn / 2) + (turn % 2 ? Math.ceil(count / 2) : 0);
  for (const { left, right } of ranges) {
    if (offset < right - left) {
      const first = films[left],
        second = films[right - offset];
      const shared = first.providers.find((k) => second.providers.includes(k));
      return {
        count,
        minutes: first.minutes + intervalMinutes + second.minutes,
        films: [first, second].map((f) => ({ ...f, service: shared || f.providers[0] })),
      };
    }
    offset -= right - left;
  }
  return null;
}
