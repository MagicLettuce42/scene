import { correctedOffers } from "./availability-corrections";
import { servicesForRegion, titleForRegion, type Title } from "./catalogue";
import { londonDate } from "./episode-calendar";
import { resolveRegion, type Region } from "./region";

export type AvailabilityFilter = "all" | "available" | "upcoming" | "unchecked" | "unavailable";
export const availabilityLabels = {
  all: "All saved titles",
  available: "Available now",
  upcoming: "Coming soon",
  unchecked: "Check availability",
  unavailable: "Not on my services",
} as const;

type Listing = { status: "unchecked" | "unavailable" | "upcoming"; service?: never }
  | { status: "available"; service: string };

// Filter the listing and choose the displayed service together. A cached
// provider name alone is not evidence that a title is still included.
export function serviceListing(
  source: Title, selected: string[], now = new Date(), region: Region = resolveRegion(source.availabilityRegion),
): Listing {
  const title = titleForRegion(source, region);
  const release = title.upcomingRelease;
  if (release && release.date > londonDate(now) &&
      (release.kind !== "streaming" || selected.includes(release.service)))
    return { status: "upcoming" };
  const checked = Date.parse(title.checked || "");
  const age = now.getTime() - checked;
  if (!selected.length || !title.live || !Number.isFinite(age) || age < -60000 || age > 86400000)
    return { status: "unchecked" };
  const offers = correctedOffers(title, title.offers, now.getTime());
  const service = servicesForRegion(region).find(s => selected.includes(s.key) &&
    offers.some(o => o.key === s.key && (o.type === "sub" || o.type === "free")));
  return service ? { status: "available", service: service.name } : { status: "unavailable" };
}

export function watchlistAvailability(title: Title, selected: string[], now = new Date(), region?: Region) {
  return serviceListing(title, selected, now, region).status;
}

export function cleanAvailabilityFilter(value: unknown): AvailabilityFilter {
  return typeof value === "string" && Object.hasOwn(availabilityLabels, value)
    ? (value as AvailabilityFilter)
    : "all";
}
