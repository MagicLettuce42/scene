"use client";
import { useState } from "react";
import { BookOpen, ChevronRight, Clock3, Gamepad2, Sparkles, Tv } from "lucide-react";
import { services } from "../../lib/catalogue";
import { type DiscoveryQuery, gameSuggestions, mangaSuggestions } from "../../lib/discovery-queries";
import { gamePlatforms, games } from "../../lib/gaming";
import GameSearchCard from "./game-search-card";
import type { HubProps } from "./scene-items";

export function SearchIdeas({
  search,
  gaming,
  selected,
}: {
  search: (value: string) => void;
  gaming: boolean;
  selected: string[];
}) {
  const service = services.find((s) => selected.includes(s.key));
  return (
    <details className="search-ideas">
      <summary>
        <Sparkles size={19} />
        <strong>Try a smarter search</strong>
      </summary>
      <div>
        {[
          ...(service
            ? ([
                [Tv, "Something like Stranger Things"],
                [Clock3, "A film under 90 minutes on " + service.name],
              ] as const)
            : []),
          ...(gaming ? ([[Gamepad2, "A cosy game for a Sunday afternoon"]] as const) : []),
          [BookOpen, "Manga similar to Death Note"] as const,
        ].map(([Icon, text]) => (
          <button key={text} onClick={() => search(text)}>
            <Icon size={18} />
            <span>{text}</span>
            <ChevronRight size={16} />
          </button>
        ))}
      </div>
    </details>
  );
}
type Props = {
  query: Exclude<DiscoveryQuery, { type: "screen" }>;
  library: Pick<HubProps["library"], "games" | "gamingEnabled" | "gamingPlatforms">;
  onStatus: (id: string, status: "playing" | "later" | "finished" | null) => void;
  searchManga: (value: string) => void;
  settings: () => void;
};
export function ReadingAndGames({ query, library, onStatus, searchManga, settings }: Props) {
  const [all, setAll] = useState(false);
  if (query.type === "manga") {
    const picks = mangaSuggestions(query.seed);
    return (
      <section className="reading-path">
        <small>
          <BookOpen size={17} />
          Scene reading picks
        </small>
        <h2>More like {query.seed}</h2>
        {picks ? (
          <>
            <p>{picks.note} Choose a title to find its manga editions.</p>
            <div>
              {picks.items.map((name, index) => (
                <button key={name} onClick={() => searchManga(name)}>
                  <span>0{index + 1}</span>
                  <strong>{name}</strong>
                  <ChevronRight size={20} />
                </button>
              ))}
            </div>
          </>
        ) : (
          <p>We haven’t curated similar reads for this title yet.</p>
        )}
        <button className="text-button" onClick={() => searchManga(query.seed)}>
          Search manga for “{query.seed}”
        </button>
      </section>
    );
  }
  if (!library.gamingEnabled)
    return (
      <div className="quiet-empty">
        <p>Gaming is switched off.</p>
        <button className="text-button" onClick={settings}>
          Open gaming settings
        </button>
      </div>
    );
  const { label, note, items } = gameSuggestions(query, games, all ? [] : library.gamingPlatforms);
  const platform = gamePlatforms.find((p) => p.id === query.platform);
  return (
    <section className="game-picks">
      <h2>
        {label}
        {platform && " on " + platform.short}
      </h2>
      <p>{note} Hand-picked from Scene’s game catalogue.</p>
      {!platform && library.gamingPlatforms.length > 0 && (
        <div className="scene-segments" role="group" aria-label="Game platforms">
          <button aria-pressed={!all} onClick={() => setAll(false)}>
            My platforms
          </button>
          <button aria-pressed={all} onClick={() => setAll(true)}>
            All platforms
          </button>
        </div>
      )}
      {items.length ? (
        <div className="poster-grid">
          {items.map((game) => (
            <GameSearchCard inPicks key={game.id} game={game} collection={library.games} onStatus={onStatus} />
          ))}
        </div>
      ) : (
        <p>No picks for these platforms yet.</p>
      )}
    </section>
  );
}
