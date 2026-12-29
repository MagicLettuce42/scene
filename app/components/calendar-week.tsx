"use client";
import { useState } from "react";
import { ChevronRight, Clock3, Plus, Wallet, CalendarDays } from "lucide-react";
import { addDays } from "../../lib/episode-calendar";
import { episodeLabel, type CalendarPlan } from "../../lib/episode-plans";
import { calendarWeek, durationLabel, watchMinutes } from "../../lib/calendar-week";
import { formatMoney } from "../../lib/subscriptions";
import type { ShelfItem } from "../../lib/scene-shelf";
import { Cover, type HubProps } from "./scene-items";
import { ServiceMark } from "./catalogue-cards";
import type { useReleaseDates } from "./use-release-dates";

const localDate = (iso: string) => new Date(iso + "T12:00:00");
export function weekLabel(start: string) {
  const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
  return dateFormat.formatRange(localDate(start), localDate(addDays(start, 6)));
}

type Props = {
  library: Pick<HubProps["library"], "selected" | "region" | "serviceCosts">;
  items: ShelfItem[];
  scheduled: CalendarPlan[];
  start: string;
  today: string;
  release: ReturnType<typeof useReleaseDates>;
  choose: (item: ShelfItem) => void;
  edit: (plan: CalendarPlan) => void;
  add: (date: string) => void;
};

function Entry({
  item,
  label,
  detail,
  click,
  release = false,
}: {
  item: ShelfItem;
  label: string;
  detail: string;
  click: () => void;
  release?: boolean;
}) {
  return (
    <button type="button" className="agenda-entry" onClick={click}>
      <span className="agenda-art" aria-hidden="true">
        <Cover item={item} />
      </span>
      <span>
        <small data-release={release}>{label}</small>
        <strong>{item.name}</strong>
        {detail && <span>{detail}</span>}
      </span>
      <ChevronRight size={17} />
    </button>
  );
}

function planDetail(plan: CalendarPlan) {
  const minutes = plan.minutes ?? watchMinutes(plan);
  const kind = plan.item.format;
  const label = plan.episode
    ? episodeLabel(plan.episode)
    : kind === "movie"
      ? "Film"
      : kind === "game"
        ? "Play"
        : kind === "manga"
          ? "Read"
          : "TV series";
  return [
    label,
    minutes ? durationLabel(minutes) + (kind === "series" && !plan.episode ? " per episode" : "") : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

export default function CalendarWeek({
  library,
  items,
  scheduled,
  start,
  today,
  release,
  choose,
  edit,
  add,
}: Props) {
  const [showCharges, setShowCharges] = useState(false);
  const { region, selected, serviceCosts } = library;
  const week = calendarWeek({
    start,
    today,
    items,
    plans: scheduled,
    releases: release.dates,
    region,
    selected,
    costs: serviceCosts,
  });
  return (
    <section className="week-agenda" aria-label="Week at a glance">
      <div className="agenda-summary">
        <small>
          {week.minutes ? (
            <>
              <Clock3 size={16} />
              Estimated screen time
            </>
          ) : (
            <>
              <CalendarDays size={16} />
              Your week
            </>
          )}
        </small>
        <strong>
          {week.minutes
            ? durationLabel(week.minutes)
            : week.planCount
              ? week.planCount + (week.planCount === 1 ? " plan" : " plans")
              : "Open week"}
        </strong>
        <span>
          {week.minutes > 0 && week.planCount + (week.planCount === 1 ? " plan · " : " plans · ")}
          {week.releaseCount + (week.releaseCount === 1 ? " release" : " releases")}
        </span>
      </div>
      <div className="agenda-notes">
        {week.minutes > 0 && (
          <p>
            Uses remaining film time and one episode per TV plan.
            {week.unknown && " Missing runtimes are excluded."}
          </p>
        )}
        {week.renewalCount > 0 && (
          <button type="button" aria-pressed={showCharges} onClick={() => setShowCharges((v) => !v)}>
            <Wallet size={17} />
            {showCharges ? "Hide renewals" : "Show renewals"}
            <span aria-hidden="true" />
          </button>
        )}
        {showCharges && week.renewalCount > 0 && (
          <p className="agenda-cost" role="status">
            {formatMoney(week.renewalTotal, region)} estimated this week from your saved prices. Renewals stay
            out of calendar exports.
          </p>
        )}
      </div>
      {week.days.map((day) => {
        const date = localDate(day.date);
        const charges = showCharges ? day.renewals : [];
        const empty = !day.planned.length && !day.releases.length && !charges.length;
        return (
          <section
            key={day.date}
            className="agenda-day"
            data-today={day.date === today}
            aria-label={date.toLocaleDateString("en-GB", { weekday: "long", month: "long", day: "numeric" })}
          >
            <time dateTime={day.date}>
              <small>
                {day.date === today ? "Today" : date.toLocaleDateString("en-GB", { weekday: "short" })}
              </small>
              <b>{date.getDate()}</b>
            </time>
            <div>
              {day.planned.map((plan) => (
                <Entry
                  key={plan.key}
                  item={plan.item}
                  label="Planned"
                  detail={planDetail(plan)}
                  click={() => edit(plan)}
                />
              ))}
              {day.releases.map((r) => (
                <Entry
                  key={r.id}
                  item={r.item}
                  label="New release"
                  detail={r.label}
                  release
                  click={() => choose(r.item)}
                />
              ))}
              {charges.map((r) => (
                <div className="agenda-charge" key={r.key}>
                  <ServiceMark serviceKey={r.key} />
                  <span>
                    <small>Estimated renewal</small>
                    <strong>{r.name}</strong>
                  </span>
                  <b>{formatMoney(r.amount, region)}</b>
                </div>
              ))}
              {empty && <span className="agenda-empty">{day.date < today ? "No plans" : "Free evening"}</span>}
            </div>
            {day.date >= today && (
              <button
                className="agenda-add"
                aria-label={
                  "Add a plan for " + date.toLocaleDateString("en-GB", { day: "numeric", month: "long" })
                }
                onClick={() => add(day.date)}
              >
                <Plus size={19} />
              </button>
            )}
          </section>
        );
      })}
      {release.busy && <p role="status">Checking releases…</p>}
      {release.partial && <p>Some release dates couldn’t be checked.</p>}
      {release.more && (
        <button className="text-button" onClick={release.more}>
          Check more tracked titles
        </button>
      )}
    </section>
  );
}
