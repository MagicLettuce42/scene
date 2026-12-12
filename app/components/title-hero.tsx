import { Star } from "lucide-react";
import type { Title } from "../../lib/catalogue";
import { Poster } from "./catalogue-cards";

export default function TitleHero({ title }: { title: Title }) {
  const film = title.kind === "movie";
  const mins = title.runtime || 0;
  const runtime =
    film && mins >= 60
      ? [Math.floor(mins / 60) + "h", mins % 60 ? (mins % 60) + "m" : ""].join(" ").trim()
      : mins
        ? mins + (film ? " min" : " min / ep")
        : null;
  return (
    <header className={"title-hero" + (title.backdrop ? "" : " no-landscape")}>
      {title.backdrop && (
        <picture>
          {title.backdrop.startsWith("https://image.tmdb.org/t/p/w780/") && (
            <source
              media="(min-width: 700px) and (min-resolution: 1.5dppx)"
              srcSet={title.backdrop.replace("/w780/", "/w1280/")}
            />
          )}
          <img
            className="title-landscape"
            key={title.backdrop}
            alt=""
            src={title.backdrop}
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.hidden = true;
            }}
          />
        </picture>
      )}
      <div className="hero-print">
        <Poster title={title} priority decorative />
      </div>
      <div className="hero-text">
        <div className="hero-type">
          {film ? "Film" : "TV series"}
          {title.dataSource === "tmdb" && !!title.rating && (
            <span>
              <Star fill="currentColor" size={13} />
              {title.rating.toFixed(1)} · TMDB
            </span>
          )}
        </div>
        <h2 id="dialog-title">{title.name}</h2>
        <div className="hero-facts">
          {[title.year, runtime, ...title.genres.slice(0, 2)].filter(Boolean).join(" · ")}
        </div>
      </div>
    </header>
  );
}
