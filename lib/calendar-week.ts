import { remainingFilmTime } from "./film-progress";
import { servicesForRegion } from "./catalogue";
import { addDays } from "./episode-calendar";
import type { CalendarPlan } from "./episode-plans";
import type { Region } from "./region";
import type { ShelfItem } from "./scene-shelf";
import type { DateEntry } from "./smart-calendar";
import { nextRenewal, readCosts, type ServiceCosts } from "./subscriptions";

type ProjectedCharge = { key: string; name: string; amount: number; date: string };
type WeeklyInput = {
  start: string;
  today: string;
  plans: CalendarPlan[];
  items: ShelfItem[];
  releases: DateEntry[];
  region: Region;
  selected: string[];
  costs: ServiceCosts;
};

export function watchMinutes(plan: CalendarPlan) {
  if (!("title" in plan.item)) return 0;
  const runtime = plan.item.title.runtime;
  if (plan.episode && plan.minutes) return plan.minutes;
  if (plan.item.format === "movie" && plan.item.filmMinutes)
    return remainingFilmTime(plan.item.filmMinutes, runtime) ?? 0;
  return runtime && Number.isSafeInteger(runtime) && runtime > 0 ? runtime : 0;
}
export function durationLabel(minutes: number) {
  const hours = Math.floor(minutes / 60);
  return [hours && hours + "h", minutes % 60 && (minutes % 60) + "m"].filter(Boolean).join(" ");
}
export function calendarWeek({ start, today, plans, items, releases, region, selected, costs }: WeeklyInput) {
  const end = addDays(start, 6);
  const within = (date: string) => date >= start && date <= end;
  const weekPlans = plans.filter((p) => within(p.date));
  const library = new Map(items.map((item) => [item.key, item]));
  const seen = new Set<string>();
  const premieres = releases.flatMap((entry) => {
    const item = library.get(entry.key);
    const id = JSON.stringify([entry.key, entry.date, entry.label]);
    if (!item || !within(entry.date) || seen.has(id)) return [];
    seen.add(id);
    return [{ ...entry, item, id }];
  });
  // Calculate from the original billing date, even across a shorter month.
  // A saved date is an estimate of a future renewal, never a record of payment.
  const charges: ProjectedCharge[] = [];
  const prices = readCosts(region, costs);
  for (const { key, name } of servicesForRegion(region)) {
    if (!selected.includes(key) || !prices[key]?.renewal) continue;
    const date = nextRenewal(prices[key], start > today ? start : today);
    if (date && within(date)) charges.push({ key, name, date, amount: prices[key].amount });
  }
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(start, i);
    const planned = weekPlans.filter((p) => p.date === date);
    return {
      date,
      planned,
      releases: premieres.filter((d) => d.date === date),
      renewals: charges.filter((r) => r.date === date),
    };
  });
  const minutes = weekPlans.reduce((total, p) => total + watchMinutes(p), 0);
  return {
    days,
    minutes,
    planCount: weekPlans.length,
    releaseCount: premieres.length,
    unknown: weekPlans.some((p) => "title" in p.item && !watchMinutes(p)),
    renewalCount: charges.length,
    renewalTotal: charges.reduce((n, c) => n + c.amount, 0),
  };
}
