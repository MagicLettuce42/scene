import type { ShelfGroup, ShelfItem } from "./scene-shelf";

export type Format = ShelfItem["format"] | "all";
export type Stage = ShelfGroup | "All statuses";
export const formats = { all: "All", movie: "Films", series: "TV", game: "Games", manga: "Manga" } as const;
const labels = { movie: "Film", series: "TV series", game: "Game", manga: "Manga" };

function fold(s: string) {
  return s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/[’']/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}
export function libraryMeta(item: ShelfItem) {
  const year = "title" in item ? item.title.year :
    item.format === "game" ? item.game.date?.slice(0, 4) : item.manga.startDate?.slice(0, 4);
  return [labels[item.format], year, item.format === "game" && item.game.edition].filter(Boolean).join(" · ");
}

// Keep the search index in memory. Do not index private notes, reviews or import data.
export function libraryIndex(items: ShelfItem[]) {
  return items.map(item => {
    const aliases = item.format === "game" ? item.game.aliases || [] : [];
    const name = fold(item.name);
    return { item, name, terms: fold([name, libraryMeta(item), ...aliases].join(" ")) };
  });
}
export function findLibrary(index: ReturnType<typeof libraryIndex>, query: string, format: Format, stage: Stage) {
  const text = fold(query), words = text.split(" ");
  const found = index.filter(({item, terms}) => (format === "all" || format === item.format)
    && (stage === "All statuses" || stage === item.group) && words.every(word => terms.includes(word)));
  if (text) {
    const rank = (s: string) => s === text ? 0 : s.startsWith(text) ? 1 : s.includes(text) ? 2 : 3;
    found.sort((a, b) => rank(a.name) - rank(b.name));
  }
  return found.map(({item}) => item);
}
