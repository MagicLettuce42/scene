import { useState } from "react";
import { BookOpen, ChevronRight } from "lucide-react";
import { correctedOffers } from "../../lib/availability-corrections";
import { services, titleForRegion, type Title } from "../../lib/catalogue";
import { clientRegion } from "../../lib/region-client";
import { type useLibrarySync } from "../../lib/use-library-sync";
import { type ShelfItem } from "../../lib/scene-shelf";
import { type CardActions, Poster, myOffers } from "./catalogue-cards";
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
  if (item.format === "game") return <GameArtwork game={item.game} priority={priority} decorative />;
  if (item.format === "manga")
    return item.manga.poster && !failed ? (
      <img
        alt=""
        loading={priority ? "eager" : "lazy"}
        key={item.manga.poster}
        src={item.manga.poster}
        onLoad={event => event.currentTarget.setAttribute("data-ready", "")}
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
export function serviceLabel(source: Title, selected: string[], type = "all") {
  const title = titleForRegion(source, clientRegion());
  const offer = myOffers(correctedOffers(title, title.offers), selected, type)[0];
  return offer && (services.find(s => s.key === offer.key)?.name || offer.name);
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
    <button type="button" className="scene-row" data-format={item.format} onClick={click} aria-pressed={selected}>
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
