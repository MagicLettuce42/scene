"use client";

import { useState } from "react";
import { Film, Star, Tv } from "lucide-react";
import type { Title } from "../../lib/catalogue";
import { Poster } from "./catalogue-cards";

export default function TitleHero({ title }: { title: Title }) {
  const [failed, setFailed] = useState<string | null>(null);
  const backdrop = title.backdrop && title.backdrop !== failed ? title.backdrop : null;
  const film = title.kind === "movie";
  const Icon = film ? Film : Tv;
  const mins = title.runtime || 0;
  const runtime =
    film && mins >= 60
      ? [Math.floor(mins / 60) + "h", mins % 60 ? (mins % 60) + "m" : ""].join(" ").trim()
      : mins
        ? mins + (film ? " min" : " min / ep")
        : null;
  const facts = [title.year, runtime].filter(Boolean);
  const genres = title.genres.slice(0, 2).join(" · ");
  return (
    <header className={"title-hero" + (backdrop ? "" : " no-landscape")}>
      {backdrop ? (
        <picture>
          {backdrop.startsWith("https://image.tmdb.org/t/p/w780/") && (
            <source
              media="(min-width: 700px) and (min-resolution: 1.5dppx)"
              srcSet={backdrop.replace("/w780/", "/w1280/")}
            />
          )}
          <img
            className="title-landscape"
            key={backdrop}
            alt=""
            src={backdrop}
            fetchPriority="high"
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={(e) => {
              const image = e.currentTarget;
              if (image.naturalWidth < image.naturalHeight) setFailed(backdrop);
              else image.setAttribute("data-ready", "");
            }}
            onError={() => setFailed(backdrop)}
          />
        </picture>
      ) : title.poster ? (
        <div className="hero-glow" aria-hidden="true">
          <Poster title={title} priority decorative />
        </div>
      ) : null}
      {title.poster && (
        <div className="hero-print" aria-hidden="true">
          <Poster title={title} priority decorative />
        </div>
      )}
      <div className="hero-text">
        <div className="hero-type">
          <Icon size={15} aria-hidden="true" />
          {film ? "Film" : "TV series"}
          {title.dataSource === "tmdb" && !!title.rating && (
            <span className="hero-score">
              <Star fill="currentColor" size={13} aria-hidden="true" />
              {title.rating.toFixed(1)} <span>TMDB</span>
            </span>
          )}
        </div>
        <h2 id="dialog-title">{title.name}</h2>
        {(facts.length > 0 || genres) && (
          <div className="hero-facts">
            {facts.length > 0 && <span>{facts.join(" · ")}</span>}
            {genres && <span>{genres}</span>}
          </div>
        )}
      </div>
    </header>
  );
}
