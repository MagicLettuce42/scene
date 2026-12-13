import { correctedOffers } from "./availability-corrections";
import { servicesForRegion, titleForRegion, sameTitle, type Title } from "./catalogue";
import { validCalendarDate } from "./episode-calendar";
import type { Region } from "./region";

export type ServiceCost = { amount: number; cycle: "month" | "year"; renewal?: string };
export type ServiceCosts = Record<string, ServiceCost>;
export function parseAmount(input: string) {
  const text = input.trim();
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(text)) return null;
  const [whole, part = ""] = text.split(".");
  return Number(whole) * 100 + Number(part.padEnd(2, "0"));
}
export function cleanCost(value: unknown): ServiceCost | null {
  const cost = value as ServiceCost;
  if (
    !cost ||
    !Number.isSafeInteger(cost.amount) ||
    cost.amount < 0 ||
    cost.amount > 999999 ||
    (cost.cycle !== "year" && cost.cycle !== "month") ||
    (cost.renewal !== undefined && (typeof cost.renewal !== "string" || !validCalendarDate(cost.renewal)))
  )
    return null;
  return { amount: cost.amount, cycle: cost.cycle, ...(cost.renewal ? { renewal: cost.renewal } : {}) };
}
export function readCosts(region: Region, costs?: ServiceCosts): ServiceCosts {
  const result: ServiceCosts = {};
  for (const { key } of servicesForRegion(region)) {
    const cost = cleanCost(costs?.[key]);
    if (cost) result[key] = cost;
  }
  return result;
}
export const formatMoney = (cents: number, region: Region) =>
  new Intl.NumberFormat(region === "GB" ? "en-GB" : "en-US", {
    style: "currency",
    currency: region === "GB" ? "GBP" : "USD",
  }).format(cents / 100);
export function nextRenewal(cost: ServiceCost, today: string) {
  if (!cost.renewal || !validCalendarDate(cost.renewal) || !validCalendarDate(today)) return;
  if (cost.renewal >= today) return cost.renewal;
  const [, month, day] = cost.renewal.split("-").map(Number);
  const [year, current] = today.split("-").map(Number);
  // Always anchor to the original day, even after a short month or leap year.
  const occurrence = (y: number, m: number) => {
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return new Date(Date.UTC(y, m - 1, Math.min(day, last))).toISOString().slice(0, 10);
  };
  const annual = cost.cycle === "year",
    m = annual ? month : current;
  const candidate = occurrence(year, m);
  return candidate >= today ? candidate : occurrence(year + Number(annual), m + Number(!annual));
}
export function matchedServices(source: Title, region: Region, selected: string[]) {
  const t = titleForRegion(source, region);
  return [
    ...new Set(
      correctedOffers(t, t.offers)
        .filter((o) => (o.type === "sub" || o.type === "free") && selected.includes(o.key))
        .map((o) => o.key),
    ),
  ];
}
export function subscriptionSummary(
  region: Region,
  selected: string[],
  costs: ServiceCosts,
  saved: Title[],
  today: string,
) {
  const services = servicesForRegion(region).filter((s) => selected.includes(s.key));
  const active = services.map((s) => s.key);
  const available: { title: Title; keys: string[] }[] = [];
  for (const title of saved) {
    const keys = matchedServices(title, region, active);
    if (keys.length && !available.some((entry) => sameTitle(entry.title, title)))
      available.push({ title, keys });
  }
  let annual = 0,
    priced = 0;
  const rows = services.map((service) => {
    const cost = cleanCost(costs[service.key]);
    if (cost) {
      annual += cost.amount * (cost.cycle === "month" ? 12 : 1);
      priced++;
    }
    const matches = available.filter((entry) => entry.keys.includes(service.key));
    return {
      service,
      cost,
      renewal: cost ? nextRenewal(cost, today) : undefined,
      matches,
      only: matches.filter((entry) => entry.keys.length === 1).length,
    };
  });
  rows.sort((a, b) => (a.renewal || "9999").localeCompare(b.renewal || "9999"));
  return {
    rows,
    priced,
    annual,
    monthly: Math.round(annual / 12),
    available,
    covered: available.length,
    overlap: available.filter((x) => x.keys.length > 1).length,
  };
}

export type SubscriptionSummaryData = ReturnType<typeof subscriptionSummary>;

// Check each title once, including titles listed by more than one paused service.
export function pauseImpact(summary: SubscriptionSummaryData, paused: string[]) {
  const excluded = summary.rows.filter((row) => paused.includes(row.service.key));
  const affected = summary.available.filter(({ keys }) => keys.some((k) => paused.includes(k)));
  const lost: Title[] = [];
  const retained: { title: Title; providers: string[] }[] = [];
  for (const { title, keys } of affected) {
    const providers = keys.filter((key) => !paused.includes(key));
    if (providers.length) retained.push({ title, providers });
    else lost.push(title);
  }
  const saving = excluded.reduce(
    (sum, { cost }) => sum + (cost ? cost.amount * (cost.cycle === "year" ? 1 : 12) : 0),
    0,
  );
  return {
    lost,
    retained,
    remaining: summary.covered - lost.length,
    saving,
    annual: summary.annual - saving,
    unpriced: excluded.filter((row) => !row.cost).length,
  };
}
