import { correctedOffers } from "./availability-corrections";
import { servicesForRegion, sameTitle, titleForRegion, type Title } from "./catalogue";
import { londonDate } from "./episode-calendar";
import type { Region } from "./region";
import { formatMoney, type ServiceCost } from "./subscriptions";
import { cleanUpcomingRelease } from "./upcoming";
import { serviceListing } from "./watchlist-availability";

export type PlannerService = {
  key: string;
  name: string;
  current: boolean;
  locked: boolean;
  cost: ServiceCost;
};
export type PlannerPick = {
  title: Title;
  keys: string[];
  from: number;
  arrival?: string;
  reason?: "Check availability" | "No included listing" | "Outside these months";
};
export type Plan = {
  months: { services: PlannerService[]; cost: number; picks: PlannerPick[]; actions: string[] }[];
  total: number;
  missed: PlannerPick[];
};

export function planningMonths(today: string) {
  const [year, month] = today.split("-").map(Number);
  return [0, 1, 2].map(offset => new Date(Date.UTC(year, month + offset, 1)).toISOString().slice(0, 7));
}

export function plannerPicks(titles: Title[], region: Region, months: string[], now: Date): PlannerPick[] {
  const providers = servicesForRegion(region).map(s => s.key);
  const today = londonDate(now);
  const picks: PlannerPick[] = [];
  for (const source of titles) {
    if (picks.some(p => sameTitle(source, p.title))) continue;
    const title = titleForRegion(source, region);
    const release = cleanUpcomingRelease(title.upcomingRelease);
    if (release?.kind === "streaming" && release.region === region && release.date > today &&
        release.verifiedOn <= today && providers.includes(release.service)) {
      const from = months.findIndex(month => month >= release.date.slice(0, 7));
      picks.push(from < 0 ? { title, keys: [], from: 0, reason: "Outside these months" }
        : { title, keys: [release.service], from, arrival: release.date });
      continue;
    }
    const { status } = serviceListing(title, providers, now, region);
    const keys = status === "available"
      ? [...new Set(correctedOffers(title, title.offers, now.getTime())
          .filter(o => (o.type === "sub" || o.type === "free") && providers.includes(o.key))
          .map(o => o.key))]
      : [];
    picks.push({ title, keys, from: 0, reason: keys.length ? undefined :
      status === "unavailable" ? "No included listing" : "Check availability" });
  }
  return picks;
}

export const monthlyCost = ({ cost }: PlannerService) =>
  cost.cycle === "year" ? Math.round(cost.amount / 12) : cost.amount;

type Schedule = { order: number[]; covered: number; cost: number; swaps: number; wait: number };

function preferable(a: Schedule, b: Schedule) {
  return b.covered - a.covered || a.cost - b.cost || a.swaps - b.swaps || a.wait - b.wait;
}

export function servicePlan(services: PlannerService[], picks: PlannerPick[]) {
  // Region catalogues contain at most 11 providers. Each bit represents one priced provider.
  const size = 1 << services.length;
  const all = size - 1;
  const bit = (i: number) => 1 << i;
  const maskFor = (test: (s: PlannerService) => boolean) =>
    services.reduce((m, s, i) => test(s) ? m | bit(i) : m, 0);
  const current = maskFor(s => s.current);
  const fixed = maskFor(s => s.locked || s.cost.cycle === "year" || (s.current && !monthlyCost(s)));
  const keys = picks.map(p => maskFor(s => p.keys.includes(s.key)));
  const fees = services.map(monthlyCost);
  const costs = new Int32Array(size);
  const counts = new Int32Array(size);
  const staticTitles = new Int32Array(size);
  const arrivals = services.map(() => [0, 0, 0]);
  let relevant = 0;
  picks.forEach(({ from }, i) => {
    const mask = keys[i];
    relevant |= mask;
    if (!mask) return;
    // A dated arrival has exactly one provider. Existing listings can overlap.
    if (!from) staticTitles[mask]++;
    else for (let t = from; t < 3; t++) arrivals[31 - Math.clz32(mask)][t]++;
  });
  // Count all titles whose providers are a subset of each mask. The complement
  // then gives the number covered by any set of services, without double counting.
  for (let i = 0; i < services.length; i++) {
    for (let m = 1; m < size; m++) {
      if (m & bit(i)) {
        staticTitles[m] += staticTitles[m ^ bit(i)];
        costs[m] += fees[i];
        counts[m]++;
      }
    }
  }
  const coverage = (mask: number) => staticTitles[all] - staticTitles[all ^ mask];
  const optional = services.map((_, i) => i).filter(i => bit(i) & relevant & ~fixed);
  const masks = [fixed, fixed, fixed];
  // Compute the best schedule for each peak once. Moving the limit slider
  // only filters this shortlist, even when comparing the entire region.
  const options = new Map<number, Schedule>();
  let possible = -1, minimum = Infinity;
  // Listings persist in this projection, and dated arrivals only add options.
  // One month per flexible service covers everything it could cover in multiple
  // months by choosing its latest month. Enumerate skip or one of three months.
  function visit(index: number, used: number, extra: number, delay: number) {
    if (index < optional.length) {
      const i = optional[index], flag = bit(i);
      visit(index + 1, used, extra, delay);
      if (coverage(used | flag) === coverage(used) && !arrivals[i][2]) return;
      for (let t = 0; t < 3; t++) {
        masks[t] |= flag;
        visit(index + 1, used | flag, extra + arrivals[i][t], delay + t * arrivals[i][t]);
        masks[t] ^= flag;
      }
      return;
    }
    const [a, b, c] = masks;
    const covered = coverage(used) + extra;
    const peak = Math.max(costs[a], costs[b], costs[c]);
    if (covered > possible || (covered === possible && peak < minimum)) {
      possible = covered;
      minimum = peak;
    }
    const previous = options.get(peak);
    if (previous && covered < previous.covered) return;
    const cost = costs[a] + costs[b] + costs[c];
    const swaps = counts[current ^ a] + counts[a ^ b] + counts[b ^ c];
    const wait = delay + 2 * coverage(used) - coverage(a) - coverage(a | b);
    const candidate = { order: masks, covered, cost, swaps, wait };
    if (!previous || preferable(candidate, previous) < 0) {
      options.set(peak, { ...candidate, order: masks.slice() });
    }
  }
  visit(0, fixed, arrivals.reduce((n, a, i) => n + (fixed & bit(i) ? a[2] : 0), 0), 0);

  function describe(order: number[]): Plan {
    const months = order.map((mask, t) => {
      const before = t ? order[t - 1] : current;
      const actions: string[] = [];
      for (const [label, group] of [["Keep", before & mask], ["Pause", before & ~mask], ["Add", mask & ~before]] as const) {
        if (group) actions.push(label + " " + services.filter((_, i) => bit(i) & group).map(s => s.name).join(", "));
      }
      return { services: services.filter((_, i) => bit(i) & mask), cost: costs[mask],
        picks: [] as PlannerPick[], actions: actions.length ? actions : ["No services needed"] };
    });
    const missed = picks.filter((pick, i) => {
      const t = order.findIndex((mask, j) => j >= pick.from && (mask & keys[i]) !== 0);
      if (t < 0) return true;
      months[t].picks.push(pick);
      return false;
    });
    return { months, total: months.reduce((sum, month) => sum + month.cost, 0), missed };
  }
  const sorted = [...options].sort((a,b) => preferable(a[1], b[1]));
  const baseline = describe([current, current, current]);
  return (limit: number) => {
    const best = sorted.find(([peak]) => peak <= limit);
    return { suggested: best ? describe(best[1].order) : null, baseline,
      minimum, possible, fixedCost: costs[fixed] };
  };
}

export function planText(plan: Plan, labels: string[], region: Region, cap: number, baseline: boolean) {
  const money = (n: number) => formatMoney(n, region);
  const lines = ["Scene · Service planner", baseline ? "Current setup" : "Suggested plan",
    "Monthly limit " + money(cap), "Estimated total " + money(plan.total)];
  plan.months.forEach((month, i) => {
    lines.push("", labels[i] + " · " + money(month.cost), ...month.actions);
    for (const p of month.picks) lines.push("• " + p.title.name + (p.arrival ? " · from " + p.arrival : ""));
  });
  if (plan.missed.length) lines.push("", "Outside this plan", ...plan.missed.map(p => p.title.name));
  lines.push("", "Estimates assume listings continue. Annual plans stay active at their monthly equivalent.",
    "Check availability and renewal dates before switching. No subscriptions were changed.");
  return lines.join("\n");
}
