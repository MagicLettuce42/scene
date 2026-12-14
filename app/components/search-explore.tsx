"use client";
import { useState } from "react";
import { ArrowUpRight, ChevronRight, RotateCcw } from "lucide-react";
import { dailyMovies } from "../../lib/daily";
import { localDay } from "../../lib/scene-shelf";
import { type Title } from "../../lib/catalogue";
import { serviceLabel } from "./scene-items";
import { useDiscovery } from "./discover";
import { Poster, Skeletons } from "./catalogue-cards";

// Each shortcut submits a supported genre search, so normal service and paging rules apply.
const moods = [
  ["Epic sci-fi", "sci-fi films", "film-dune-2020"],
  ["Dry humour", "comedy films", "film-the-grand-budapest-hotel"],
  ["Feel-good", "family films", "film-the-wild-robot"],
  ["Whodunnits", "mystery films", "film-knives-out"],
  ["Adventure", "adventure films", "film-paddington-2"],
  ["Other worlds", "sci-fi TV series", "tv-44933"],
  ["Real stories", "documentary series", "tv-25504"],
  ["High stakes", "thriller films", "film-interstellar"],
];

function Expand({ expanded, toggle, label }: { expanded: boolean; toggle: () => void; label: string }) {
  const text = expanded ? "Show less" : "See all";
  return <button aria-expanded={expanded} aria-label={text + " " + label} onClick={toggle}>
    {text}<ChevronRight size={16} />
  </button>;
}

export function MoodGrid({ search }: { search: (query: string) => void }) {
  const [more, setMore] = useState(false);
  return (
    <section className="scene-moods" aria-label="Explore by mood">
      <div className="scene-heading">
        <h2>Explore by mood</h2>
        <Expand expanded={more} toggle={() => setMore(!more)} label="moods" />
      </div>
      <div className="mood-grid">
        {moods.slice(0, more ? moods.length : 4).map(([label, query, image]) => (
          <button key={label} onClick={() => search(query)}
            style={{ backgroundImage: "url(/posters/" + image + ".jpg)" }}>
            <ArrowUpRight size={18} />
            {label}
          </button>
        ))}
      </div>
    </section>
  );
}

export function ServicePicks({
  reviews, onOpen, ...filters
}: Parameters<typeof useDiscovery>[1] & {
  reviews: Parameters<typeof dailyMovies>[2];
  onOpen: (t: Title) => void;
}) {
  const [more, setMore] = useState(false);
  const { candidates, busy, error, data, setRetry } = useDiscovery("popular", filters);
  const picks = dailyMovies(candidates, filters.feedback, reviews, localDay(new Date()), filters.selected)
    .flatMap(({ title }) => {
      const service = serviceLabel(title, filters.selected, filters.offer);
      return service ? [{ title, service }] : [];
    });
  const warning = error || data?.message;
  return (
    <section className="search-picks" data-single-row={picks.length <= 5} aria-label="On your services">
      <div className="scene-heading">
        <h2>On your services</h2>
        {picks.length > 3 && <Expand expanded={more} toggle={() => setMore(!more)} label="service picks" />}
      </div>
      {busy && !data ? <Skeletons row count={5} label="Finding titles on your services…" /> : picks.length ? (
        <div className="pick-grid" data-expanded={more}>
          {picks.slice(0, more ? picks.length : 5).map(({ title, service }) => (
            <button key={title.id} onClick={() => onOpen(title)}>
              <span><Poster title={title} decorative /></span>
              <strong>{title.name}</strong>
              <small>{service}</small>
            </button>
          ))}
        </div>
      ) : !warning && <p>No matches on your services. Try changing your filters.</p>}
      {warning && <p role="status">{warning} <button className="text-button" onClick={() => setRetry(n => n + 1)}>
        <RotateCcw size={16} /> Retry
      </button></p>}
    </section>
  );
}
