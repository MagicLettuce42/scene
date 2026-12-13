"use client";
import { useState } from "react";
import { CalendarPlus, Check } from "lucide-react";
import type { Title } from "../../lib/catalogue";
import { validCalendarDate } from "../../lib/episode-calendar";
import { planFor, planKey } from "../../lib/watch-night";
import type { HubProps } from "./scene-items";

export const friendlyDate = (date: string) =>
  new Date(date + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
export type Planning = Pick<HubProps["library"], "plans" | "addPlans">;

export default function PlanDate({
  titles,
  library,
  today,
  onAdded,
}: {
  titles: Title[];
  library: Planning;
  today: string;
  onAdded?: (date: string) => void;
}) {
  const [date, setDate] = useState(today),
    [failed, setFailed] = useState(false);
  const existing = titles.map((t) => planFor(t, library.plans)).find(Boolean);
  if (existing)
    return (
      <div className="night-confirm" role="status">
        <Check size={16} />
        {existing.episodes ? "Episodes in your calendar" : "In your calendar · " + friendlyDate(existing.date)}
      </div>
    );
  const valid = validCalendarDate(date) && date >= today;
  return (
    <div className="night-date">
      <label>
        Watch date
        <input
          type="date"
          min={today}
          max="2100-12-31"
          value={date}
          onChange={(e) => {
            setDate(e.target.value);
            setFailed(false);
          }}
        />
      </label>
      <button
        type="button"
        className="scene-primary"
        disabled={!valid}
        onClick={() => {
          const added = library.addPlans(titles.map((t) => ({ key: planKey(t), date })));
          setFailed(!added);
          if (added) onAdded?.(date);
        }}
      >
        <CalendarPlus size={18} />
        {titles.length === 2 ? "Add both to calendar" : "Add to my calendar"}
      </button>
      {!valid && <span role="alert">Choose today or a later date.</span>}
      {failed && <span role="alert">Couldn’t add this plan. Check your calendar and try again.</span>}
    </div>
  );
}
