import { sameTitle, type Title } from "./catalogue";
import type { PersonalPick } from "./personal-recommendations";
import { moods, tonightCandidates } from "./tonight";

export type SwipeAction = "save" | "dismiss" | "watched";
export type SwipeFilters = { mood: string; genre: string; minutes: number; service: string };
export type SwipeChoice = { title: Title; action: SwipeAction; filters: SwipeFilters };
export const noFilters: SwipeFilters = { mood: "any", genre: "", minutes: 0, service: "" };

export function includedServices(title: Title) {
  return title.offers.filter(offer => offer.type === "sub" || offer.type === "free");
}

function matchesMood(title: Title, key: string) {
  const mood = moods.find(m => m.key === key);
  if (!mood || mood.key === "any") return true;
  return title.genres.some(genre =>
    genre === mood.genre ||
    ("tvGenre" in mood && genre === mood.tvGenre) ||
    (key === "escape" && ["Science-Fiction", "Science Fiction", "Supernatural"].includes(genre)) ||
    (key === "real" && genre === "Nature") ||
    (key === "gripping" && genre === "Mystery"));
}

export function swipeDeck(picks: PersonalPick[], filters: SwipeFilters, history: SwipeChoice[]) {
  const timed = new Set(tonightCandidates(picks.map(p => p.title), [], filters.minutes));
  const matches = picks.filter(({ title }) =>
    timed.has(title) && matchesMood(title, filters.mood) &&
    (!filters.genre || title.genres.includes(filters.genre)) &&
    (!filters.service || includedServices(title).some(offer => offer.key === filters.service)));
  const saved = history.filter(h => h.action === "save").reverse();
  // A save gently boosts related cards within the existing recommendation order.
  // Dismissals only remove this title for this session. Undo recomputes from history.
  const cards = matches.filter(({ title }) => !history.some(h => sameTitle(h.title, title)))
    .map((pick, index) => {
      const related = saved.find(h => h.title.genres.some(g => pick.title.genres.includes(g)));
      return {
        ...pick,
        rank: index - (related ? 2.5 : 0),
        reason: related ? "Because you saved " + related.title.name : pick.reason,
      };
    }).sort((a, b) => a.rank - b.rank);
  return { cards, total: matches.length };
}

// Negative y is up. A downward drag and a short or ambiguous drag always cancel.
export function swipeGesture(x: number, y: number, width: number) {
  const threshold = Math.max(54, Math.min(100, width * 0.19));
  if (-y >= 64 && -y > Math.abs(x) * 1.15) return "details";
  if (Math.abs(x) >= threshold && Math.abs(x) > Math.abs(y) * 1.15) return x > 0 ? "save" : "dismiss";
  return null;
}
