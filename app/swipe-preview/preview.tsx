"use client";

import { titles } from "../../lib/catalogue";
import { combineRecommendations } from "../../lib/personal-recommendations";
import SceneSwipe from "../components/scene-swipe";

// Sample UK catalogue only. No member data, storage, library writes or live lookups.
function sample(id: string) {
  const title = titles.find(t => t.id === id)!;
  return title.kind === "movie" ? { ...title, backdrop: title.poster, poster: null } : title;
}
function group(seed: string, ...ids: string[]) {
  return { seed: { title: sample(seed), liked: true }, titles: ids.map(sample) };
}
const groups = [
  group("film-interstellar", "film-dune-2020", "tv-49041", "tv-2993", "tv-25504"),
  group("tv-305", "tv-44933", "film-knives-out", "tv-45039", "tv-53647"),
  group("film-paddington-2", "film-the-wild-robot", "film-the-grand-budapest-hotel", "tv-44458", "tv-54198"),
];
const picks = combineRecommendations(groups, groups.map(g => g.seed));

export default function SwipePreview() {
  return <SceneSwipe picks={picks} />;
}
