"use client";
import { useState } from "react";
import { ChevronDown, Shuffle, Ticket, Clock3 } from "lucide-react";
import { services, type Title } from "../../lib/catalogue";
import { availableFilms, doubleBill, intervalMinutes } from "../../lib/watch-night";
import { Poster } from "./catalogue-cards";
import type { HubProps } from "./scene-items";
import PlanDate, { friendlyDate, type Planning } from "./plan-date";

type Props = Pick<HubProps, "notice"> & {
  library: Planning & Pick<HubProps["library"], "selected" | "region" | "saved" | "feedback">;
  today: string;
  open: (title: Title) => void;
};
function duration(minutes: number) {
  const h = Math.floor(minutes / 60),
    m = minutes % 60;
  return [h && h + "h", m && m + "m"].filter(Boolean).join(" ");
}
export default function DoubleBill({ library, today, open, notice }: Props) {
  const [expanded, setExpanded] = useState(false),
    [limit, setLimit] = useState(240),
    [index, setIndex] = useState(0);
  const options = availableFilms(library);
  if (options.length < 2) return null;
  const bill = expanded ? doubleBill(options, limit, index) : null;
  return (
    <section className="double-bill" aria-label="Double bill">
      <button className="bill-toggle" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        <Ticket size={24} />
        <span>
          <strong>Double bill</strong>
          <small>Two films from your saved list</small>
        </span>
        <ChevronDown size={20} />
      </button>
      {expanded && (
        <div className="bill-body">
          <div className="bill-controls">
            <div className="scene-segments" role="group" aria-label="Total time">
              {[180, 240, 300, 0].map((n) => (
                <button
                  key={n}
                  aria-pressed={limit === n}
                  onClick={() => {
                    setLimit(n);
                    setIndex(0);
                  }}
                >
                  {n ? n / 60 + " hrs" : "Any"}
                </button>
              ))}
            </div>
            {bill ? (
              <div className="bill-pair" aria-live="polite">
                {bill.films.map(({ title, minutes, service }) => (
                  <button key={title.id} onClick={() => open(title)}>
                    <span className="bill-poster">
                      <Poster title={title} decorative />
                    </span>
                    <strong>{title.name}</strong>
                    <small>
                      {services.find((s) => s.key === service)?.name} · {duration(minutes)}
                    </small>
                  </button>
                ))}
              </div>
            ) : (
              <p className="bill-empty" role="status">
                The shortest pair needs {duration(options[0].minutes + options[1].minutes + intervalMinutes)}{" "}
                with a break. Try a longer evening.
              </p>
            )}
          </div>
          {bill && (
            <div className="bill-footer">
              <div className="bill-length">
                <span>
                  <Clock3 size={17} />
                  {duration(bill.minutes)} total
                </span>
                {bill.count > 1 && (
                  <button onClick={() => setIndex((i) => i + 1)}>
                    <Shuffle size={16} />
                    Another pair
                  </button>
                )}
              </div>
              <p>Includes a {intervalMinutes}-minute break. Both films are on your selected services.</p>
              <PlanDate
                library={library}
                titles={bill.films.map((f) => f.title)}
                today={today}
                onAdded={(date) => {
                  setExpanded(false);
                  setIndex(0);
                  notice("Both films added for " + friendlyDate(date));
                }}
              />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
