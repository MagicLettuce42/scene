import { noExtraFilters, originalLanguages, type ExtraFilters } from "./catalogue-filters";
import { availabilityLabels, type AvailabilityFilter } from "./watchlist-availability";

export type BrowseFilters = {
  provider: string;
  genre: string;
  sort: string;
  hideWatched: boolean;
  availability: AvailabilityFilter;
  extra: ExtraFilters;
};

export function defaultFilters(): BrowseFilters {
  return {
    provider: "mine", genre: "all", sort: "recommended", hideWatched: true,
    availability: "all", extra: noExtraFilters(),
  };
}

export const sortLabels: Record<string, string> = {
  recommended: "Most popular", newest: "Newest first", az: "Title A–Z", rating: "Highest rated",
};

// A chip only resets its own field. Keep hidden preferences for other Watchlist tabs.
export function appliedFilters(
  filters: BrowseFilters,
  options: { service?: string; watchlist: boolean; saved: boolean; serviceOnly: boolean; series: boolean },
) {
  const chips: { key: string; label: string; remove: Partial<BrowseFilters> }[] = [];
  const { extra } = filters;
  if (filters.provider !== "mine")
    chips.push({ key: "provider", label: options.service || filters.provider, remove: { provider: "mine" } });
  if (options.serviceOnly) return chips;
  if (filters.genre !== "all")
    chips.push({ key: "genre", label: filters.genre, remove: { genre: "all" } });
  if (options.saved && filters.availability !== "all")
    chips.push({ key: "availability", label: availabilityLabels[filters.availability], remove: { availability: "all" } });
  const labels = {
    yearFrom: `From ${extra.yearFrom}`,
    yearTo: `To ${extra.yearTo}`,
    runtimeMax: `≤ ${extra.runtimeMax} min`,
    minRating: `${extra.minRating}+ score`,
    language: originalLanguages.find(([code]) => code === extra.language)?.[1] || extra.language,
  };
  for (const key of Object.keys(labels) as (keyof ExtraFilters)[]) {
    if (extra[key] && !(key === "runtimeMax" && options.series))
      chips.push({ key, label: labels[key], remove: { extra: { ...extra, [key]: noExtraFilters()[key] } } });
  }
  if (!options.watchlist && !filters.hideWatched)
    chips.push({ key: "watched", label: "Include watched", remove: { hideWatched: true } });
  if (filters.sort !== "recommended")
    chips.push({ key: "sort", label: sortLabels[filters.sort] || filters.sort, remove: { sort: "recommended" } });
  return chips;
}
