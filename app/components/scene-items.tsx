import { useState } from "react";
import { BookOpen, ChevronRight } from "lucide-react";
import { type useLibrarySync } from "../../lib/use-library-sync";
import { type ShelfItem } from "../../lib/scene-shelf";
import { type CardActions, Poster } from "./catalogue-cards";
import { type EpisodeActions } from "./episode-tracker";
import GameArtwork from "./game-artwork";

export type HubProps = {
  library: ReturnType<typeof useLibrarySync>;
  actions: CardActions;
  onPick: (key: string) => void;
  onEpisodes: EpisodeActions["onEpisodes"];
  notice: (text: string) => void;
  search: () => void;
};
export function Cover({ item, priority = false }: { item: ShelfItem; priority?: boolean }) {
  const [failed, setFailed] = useState(false);
  if (item.format === "game") return <GameArtwork game={item.game} decorative />;
  if (item.format === "manga")
    return item.manga.poster && !failed ? (
      <img
        alt=""
        loading={priority ? "eager" : "lazy"}
        src={item.manga.poster}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
      />
    ) : (
      <span className="poster-fallback">
        <BookOpen />
        {item.name}
      </span>
    );
  return <Poster title={item.title} priority={priority} decorative />;
}
export function ItemRow({
  item,
  click,
  selected,
  sub,
}: {
  item: ShelfItem;
  click: () => void;
  selected?: boolean;
  sub?: string;
}) {
  return (
    <button className="scene-row" onClick={click} aria-pressed={selected}>
      <span className="scene-thumbnail">
        <Cover item={item} />
      </span>
      <span>
        <strong>{item.name}</strong>
        <small>{sub || item.subtitle}</small>
      </span>
      <ChevronRight size={19} />
    </button>
  );
}
