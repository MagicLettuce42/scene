import { type Title, sameTitle, services } from "./catalogue";
import type { Feedback } from "./preferences";
import type { ShelfItem } from "./scene-shelf";
import { netActivity, type Moment } from "./activity-history";
export function dailyRotation<T>(items: T[], day: string, offset = 0) {
  if (!items.length) return [];
  const first = (Math.floor(Date.parse(day) / 86400000) + offset) % items.length;
  return [...items.slice(first), ...items.slice(0, first)];
}
export function dailyMovies(
  pool: Title[],
  feedback: Feedback[],
  reviews: { title: Title; rating: number | null }[],
  day: string,
  selected: string[],
) {
  const liked = [
    ...reviews
      .filter((r) => (r.rating || 0) >= 4 && !feedback.some((f) => f.hidden && sameTitle(f.title, r.title)))
      .map((r) => r.title),
    ...feedback
      .filter(
        (f) =>
          f.liked &&
          !f.hidden &&
          !reviews.some((r) => sameTitle(r.title, f.title) && r.rating && r.rating < 4),
      )
      .map((f) => f.title),
  ];
  const ranked = pool.map((title) => {
    const seed = liked.find((t) => t.genres.some((g) => title.genres.includes(g)) && !sameTitle(t, title));
    const genre = seed?.genres.find((g) => title.genres.includes(g));
    const service = services.find(
      (s) =>
        selected.includes(s.key) &&
        title.offers.some((o) => o.key === s.key && ["free", "sub"].includes(o.type)),
    );
    const score = seed && reviews.find((r) => sameTitle(r.title, seed))?.rating;
    const reason =
      seed && genre
        ? genre +
          " · " +
          (score ? "You rated " + seed.name + " " + score + "/5" : "Because you liked " + seed.name)
        : service
          ? "Included on " + service.name
          : "On your selected services";
    return { title, reason, score: seed ? 1 : 0 };
  });
  const best = ranked.filter((r) => r.score),
    more = ranked.filter((r) => !r.score);
  return [...dailyRotation(best, day), ...dailyRotation(more, day)];
}
export function recentFirst(items: ShelfItem[], history: Moment[]) {
  const last = new Map<string, number>();
  for (const m of netActivity(history)) last.set(m.key, Math.max(m.at, last.get(m.key) || 0));
  return [...items].sort((a, b) => (last.get(b.key) || 0) - (last.get(a.key) || 0));
}
