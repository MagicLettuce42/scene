import { activityCounts, netActivity, type Moment } from "./activity-history";

export const goalKinds = ["films", "series", "games", "chapters"] as const;
export type GoalKind = (typeof goalKinds)[number];
export type Targets = Partial<Record<GoalKind, number>>;
export type YearlyGoals = Record<number, Targets>;
export type GoalPatch = Partial<Record<GoalKind, number | null>>;
export type GoalChange = { type: "goals"; year: number; fields: GoalPatch; onlyMissing?: true };
export const maxTarget = 99999;

export function goalChange(year: number, fields: unknown): GoalChange | null {
  if (!Number.isInteger(year) || year < 2000 || year > 2100 ||
      !fields || typeof fields !== "object" || Array.isArray(fields)) return null;
  const entries = Object.entries(fields);
  if (!entries.length || !entries.every(([key, value]) => goalKinds.some(k => k === key) &&
    (value === null || (Number.isInteger(value) && value >= 1 && value <= maxTarget)))) return null;
  return { type: "goals", year, fields: Object.fromEntries(entries) };
}

export function copyTargets(year: number, fields: unknown): GoalChange | null {
  const change = goalChange(year, fields);
  if (!change || Object.values(change.fields).includes(null)) return null;
  return { ...change, onlyMissing: true };
}

export function readGoals(value: unknown): YearlyGoals {
  const goals: YearlyGoals = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return goals;
  for (const [year, fields] of Object.entries(value)) {
    if (!/^\d{4}$/.test(year)) continue;
    const change = goalChange(Number(year), fields);
    if (change && !Object.values(change.fields).includes(null)) goals[change.year] = change.fields as Targets;
  }
  return goals;
}

// Persist only the targets changed in this edit. Progress always comes from accepted activity.
export function applyGoals(previous: YearlyGoals | undefined, change: GoalChange) {
  const result = readGoals(previous);
  const targets = { ...result[change.year] };
  for (const kind of goalKinds) {
    // Recheck when applying the mutation, including after an offline rebase.
    if (change.onlyMissing && targets[kind] !== undefined) continue;
    const value = change.fields[kind];
    if (value === null) delete targets[kind];
    else if (value !== undefined) targets[kind] = value;
  }
  if (Object.keys(targets).length) result[change.year] = targets;
  else delete result[change.year];
  return result;
}

export function goalCounts(history: Moment[], year: number) {
  // Resolve corrections before filtering dates, so a January correction can reverse a December finish.
  const { films, series, games, chapters } = activityCounts(
    netActivity(history).filter(event => event.day.startsWith(year + "-")),
  );
  return { films, series, games, chapters };
}

export function activeGoals(history: Moment[], year: number, targets: Targets) {
  const counts = goalCounts(history, year);
  return goalKinds.flatMap(kind => {
    const target = targets[kind];
    if (!target) return [];
    const count = counts[kind];
    return [{ kind, target, count, reached: count >= target,
      remaining: Math.max(0, Math.round((target - count) * 10) / 10) }];
  });
}
