import type { View } from "./tab-memory";

export const homeSections = [
  { id: "personal", label: "For you" },
  { id: "watchlist", label: "Next on your watchlist" },
  { id: "manga", label: "Manga picks" },
  { id: "reading", label: "Continue reading manga" },
  { id: "games", label: "Games for you" },
  { id: "arrivals", label: "New on your services" },
  { id: "leaving", label: "Leaving soon" },
  { id: "tonight", label: "Watch tonight" },
  { id: "popular", label: "Popular on your services" },
  { id: "rated", label: "Highly rated films" },
  { id: "recent", label: "Recent releases" },
  { id: "short", label: "100 minutes or less" },
  { id: "calendar", label: "Upcoming episodes" },
] as const;
export type HomeSection = (typeof homeSections)[number]["id"];
export const shelfFormats = ["series", "movie", "manga", "game"] as const;
export type ShelfFormat = (typeof shelfFormats)[number];
export type HomePreferences = {
  similarPicks: boolean;
  titleStyle: "cinema" | "gallery" | "quick";
  shelf: "covers" | "list";
  formats: ShelfFormat[];
  startView: View;
  density: "compact" | "comfortable";
  sections: HomeSection[];
  hidden: HomeSection[];
};
export const defaultHome = (): HomePreferences => ({
  similarPicks: false,
  titleStyle: "cinema",
  shelf: "covers",
  formats: [...shelfFormats],
  startView: "discover",
  density: "compact",
  sections: [
    "popular",
    "personal",
    "arrivals",
    "leaving",
    "tonight",
    "rated",
    "recent",
    "short",
    "calendar",
    "watchlist",
    "manga",
    "reading",
    "games",
  ],
  hidden: ["calendar", "manga", "reading", "games"],
});
const views = ["discover", "films", "series", "upcoming", "watchlist", "gaming", "manga"];
const validSections = (v: unknown): v is HomeSection[] =>
  Array.isArray(v) &&
  v.length <= homeSections.length &&
  new Set(v).size === v.length &&
  v.every((id) => homeSections.some((s) => s.id === id));
export function validHomePatch(value: unknown): value is Partial<HomePreferences> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>,
    keys = Object.keys(v);
  return (
    keys.length > 0 &&
    keys.every((k) =>
      k === "similarPicks" ? typeof v[k] === "boolean" :
      k === "titleStyle" ? ["cinema","gallery","quick"].includes(v[k] as string) : k === "shelf"
        ? v[k] === "covers" || v[k] === "list"
        : k === "formats"
          ? Array.isArray(v[k]) &&
            v[k].length > 0 &&
            v[k].length <= shelfFormats.length &&
            new Set(v[k]).size === v[k].length &&
            v[k].every((id) => shelfFormats.includes(id))
          : k === "startView"
            ? views.includes(v[k] as string)
            : k === "density"
              ? ["compact", "comfortable"].includes(v[k] as string)
              : k === "sections"
                ? validSections(v[k]) && v[k].length === homeSections.length
                : k === "hidden"
                  ? validSections(v[k])
                  : false,
    )
  );
}
export function migrateHomePatch(value: unknown): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const migrated = { ...value } as Record<string, unknown>;
  for (const key of ["sections", "hidden"]) {
    if (Array.isArray(migrated[key]))
      migrated[key] = migrated[key].filter((id) => id !== "halloween" && id !== "next");
  }
  if (
    Array.isArray(migrated.sections) &&
    new Set(migrated.sections).size === migrated.sections.length &&
    migrated.sections.every((id) => homeSections.some((s) => s.id === id))
  ) {
    const added = homeSections
      .filter((s) => !(migrated.sections as unknown[]).includes(s.id))
      .map((s) => s.id);
    migrated.sections = [...migrated.sections, ...added];
    if (Array.isArray(migrated.hidden))
      migrated.hidden = [
        ...new Set([...migrated.hidden, ...added.filter((id) => ["manga", "reading", "games"].includes(id))]),
      ];
  }
  return migrated;
}
export function resolveHome(value?: Partial<HomePreferences>): HomePreferences {
  const d = defaultHome();
  if (!value) return d;
  // Retire old Discover shelves while keeping account order and visibility choices.
  value = migrateHomePatch(value) as Partial<HomePreferences>;
  for (const k of Object.keys(d) as (keyof HomePreferences)[])
    if (validHomePatch({ [k]: value[k] })) Object.assign(d, { [k]: value[k] });
  // Respect the manga-only preset saved by earlier releases.
  if (
    !value.formats &&
    homeSections.every((s) => ["manga", "reading"].includes(s.id) || d.hidden.includes(s.id)) &&
    (!d.hidden.includes("manga") || !d.hidden.includes("reading"))
  )
    d.formats = ["manga"];
  // Add new sections without discarding an existing customised order.
  if (validSections(value.sections)) {
    const added = d.sections.filter((id) => !value.sections!.includes(id));
    d.sections = [...value.sections, ...added];
  }
  return d;
}
