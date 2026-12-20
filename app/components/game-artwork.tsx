"use client";
import { useState } from "react";
import { Gamepad2 } from "lucide-react";
import type { Game } from "../../lib/gaming";

type Props = {
  game: Game;
  decorative?: boolean;
  priority?: boolean;
  original?: boolean;
};

export default function GameArtwork(props: Props) {
  const { game, original } = props;
  // A recycled shelf slot must never inherit the previous game's image error.
  return <GameImage key={JSON.stringify([game.id, game.image, game.wideImage, original])} {...props} />;
}

function GameImage({ game, decorative, priority, original }: Props) {
  const [failed, setFailed] = useState<string[]>([]);
  const wide = !original && game.wideImage && !failed.includes(game.wideImage) ? game.wideImage : "";
  const src = wide || game.image;
  const retina = /^https:\/\/images\.igdb\.com\/igdb\/image\/upload\/t_cover_big\/[a-zA-Z0-9_]+\.jpg$/.test(src)
    ? src.replace("/t_cover_big/", "/t_cover_big_2x/")
    : "";
  if (!src || failed.includes(src)) {
    return (
      <span
        className="game-placeholder"
        data-game-art="missing"
        aria-hidden={decorative || undefined}
        role={decorative ? undefined : "img"}
        aria-label={decorative ? undefined : `Artwork unavailable for ${game.name}`}
      >
        <Gamepad2 aria-hidden="true" />
        <span>{game.name}</span>
      </span>
    );
  }
  // If the high-density image is unavailable, retry the standard cover once.
  const srcSet = retina && !failed.includes(retina) ? `${src} 1x, ${retina} 2x` : undefined;
  return (
    <img
      key={srcSet || src}
      srcSet={srcSet}
      src={src}
      alt={decorative ? "" : `Artwork for ${game.name}`}
      data-game-art={wide ? "wide" : game.imageLayout || "portrait"}
      style={{ objectPosition: wide ? undefined : game.imagePosition }}
      referrerPolicy="no-referrer"
      loading={priority ? "eager" : "lazy"}
      onLoad={event => event.currentTarget.setAttribute("data-ready", "")}
      onError={({ currentTarget }) => {
        const failedUrl = srcSet && currentTarget.currentSrc === retina ? retina : src;
        setFailed(previous => [...previous, failedUrl]);
      }}
    />
  );
}
