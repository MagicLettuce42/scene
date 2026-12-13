"use client";
import { useState } from "react";
import { CalendarPlus, ChevronRight, Shuffle } from "lucide-react";
import { type Title, services } from "../../lib/catalogue";
import { type Region } from "../../lib/region";
import { matchedServices } from "../../lib/subscriptions";
import { findFeedback, type Feedback } from "../../lib/preferences";
import PlanDate, { type Planning } from "./plan-date";
import { localDay } from "../../lib/scene-shelf";
import { planFor } from "../../lib/watch-night";
import { Poster } from "./catalogue-cards";

type Props = {
  library: Planning;
  common: Title[];
  name: string;
  open: (title: Title) => void;
  selected: string[];
  region: Region;
  feedback: Feedback[];
};
export default function PickTogether({ library, common, name, open, selected, region, feedback }: Props) {
  const [limit, setLimit] = useState(0),
    [index, setIndex] = useState(0),
    [planning, setPlanning] = useState("");
  const candidates = common.flatMap((title) => {
    const f = findFeedback(feedback, title);
    if (f?.watched || f?.hidden) return [];
    const keys = matchedServices(title, region, selected);
    if (!keys.length) return [];
    const provider = services.find((service) => service.key === keys[0])?.name;
    return [{ title, provider }];
  });
  const choices = candidates.filter(
    ({ title }) => !limit || (title.runtime && title.runtime > 0 && title.runtime <= limit),
  );
  const current = choices[index % choices.length];
  if (!common.length) return null;
  return (
    <section className="together" aria-label={"Pick together with " + name}>
      <h3>Pick together</h3>
      {candidates.length ? (
        <>
          <p>From both watchlists, on your services.</p>
          <div className="scene-segments" role="group" aria-label="Time available">
            {[0, 45, 90, 120].map((n) => (
              <button
                key={n}
                aria-pressed={limit === n}
                onClick={() => {
                  setPlanning("");
                  setLimit(n);
                  setIndex(0);
                }}
              >
                {n ? n + " min" : "Any"}
              </button>
            ))}
          </div>
          {current ? (
            <>
              <button className="together-title" onClick={() => open(current.title)}>
                <span className="scene-thumbnail" aria-hidden="true">
                  <Poster title={current.title} decorative />
                </span>
                <span>
                  <small>{current.provider}</small>
                  <strong>{current.title.name}</strong>
                  <span>
                    {current.title.kind === "movie" ? "Film" : "TV series"}
                    {current.title.runtime
                      ? " · " +
                        current.title.runtime +
                        " min" +
                        (current.title.kind === "series" ? " per episode" : "")
                      : ""}
                  </span>
                </span>
                <ChevronRight size={19} />
              </button>
              <div className="together-actions">
                {choices.length > 1 && (
                  <button
                    className="together-next"
                    onClick={() => {
                      setPlanning("");
                      setIndex((i) => i + 1);
                    }}
                  >
                    <Shuffle size={16} />
                    Another pick
                  </button>
                )}
                {!planFor(current.title, library.plans) && (
                  <button
                    aria-expanded={planning === current.title.id}
                    onClick={() => setPlanning(planning === current.title.id ? "" : current.title.id)}
                  >
                    <CalendarPlus size={16} />
                    Plan a night
                  </button>
                )}
              </div>
              {(planning === current.title.id || planFor(current.title, library.plans)) && (
                <>
                  <PlanDate
                    key={current.title.id}
                    library={library}
                    titles={[current.title]}
                    today={localDay(new Date())}
                  />
                  <p className="together-private">Only you can see this plan.</p>
                </>
              )}
            </>
          ) : (
            <p>No shared titles with a listed runtime that fits. Try more time.</p>
          )}
        </>
      ) : (
        <p>No unwatched matches on your selected services yet.</p>
      )}
    </section>
  );
}
