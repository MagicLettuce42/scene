"use client";
import { GameGuideButton } from "./game-guide-access";
import GameArtwork from "./game-artwork";
import { ArrowUpRight, Bookmark } from "lucide-react";
import { gamePlatformLabels, gameReleaseLabel, gameStatuses, type Game } from "../../lib/gaming-state";
import { londonDate } from "../../lib/episode-calendar";
import type { GameActions } from "./gaming";

export default function GameSearchCard({
  game,
  collection,
  onStatus,
  inPicks = false,
}: GameActions & { game: Game; inPicks?: boolean }) {
  const status = collection[game.id];
  const bookmark = (
    <button
      className={`save-button ${status ? "saved" : ""}`}
      onClick={() => onStatus(game.id, status ? null : "later")}
      aria-label={status ? `Remove ${game.name} from My games` : `Add ${game.name} to Play later`}
      aria-pressed={Boolean(status)}
    >
      <Bookmark size={18} fill={status ? "currentColor" : "none"} />
    </button>
  );
  return (
    <article className="title-card game-search-card">
      <div className={`poster-wrap game-art-${game.imageLayout || "portrait"}`}>
        <a
          className="poster-open game-poster-open"
          href={game.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${game.source === "igdb" ? "Game details" : "Official page"} for ${game.name}`}
        >
          <GameArtwork game={game} decorative />
          <span className="poster-hover">
            {game.source === "igdb" ? "Game details" : "Official page"} <ArrowUpRight size={18} />
          </span>
        </a>
        {!inPicks && bookmark}
      </div>
      {inPicks ? (
        <div className="pick-meta">
          <span className="type-tag">GAME</span>
          {bookmark}
        </div>
      ) : (
        <span className="type-tag">GAME</span>
      )}
      <a className="title-name" href={game.sourceUrl} target="_blank" rel="noopener noreferrer">
        {game.name}
      </a>
      {game.edition && <p className="game-edition">{game.edition}</p>}
      <p className="title-meta game-search-platforms">
        {gamePlatformLabels(game).join(" · ") || "Platforms not listed"}
      </p>
      <p className="game-release">
        {gameReleaseLabel(game, londonDate())}
        {status ? ` · ${gameStatuses.find((s) => s.id === status)?.label}` : ""}
      </p>
      <GameGuideButton game={game} />
    </article>
  );
}
