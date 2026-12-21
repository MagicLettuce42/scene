"use client";

import { useRef, useState } from "react";
import { Bookmark, Check, ChevronRight, ScanLine } from "lucide-react";
import type { Game, GameCollection } from "../../lib/gaming-state";
import type { Title } from "../../lib/catalogue";
import { candidates } from "../../lib/screenshot-catalogue";
import type { CardActions } from "./catalogue-cards";
import { MediaDetailButton } from "./media-details";
import ScreenshotFinder from "./screenshot-finder";

export default function ScreenshotSearch({ gaming, actions, gameStatus, playLater, saved, gameDetails }: {
  gaming: boolean;
  saved: Title[];
  gameDetails: Record<string, Game>;
  actions: Pick<CardActions, "isSaved" | "onOpen" | "onSave">;
  gameStatus: GameCollection;
  playLater: (game: Game) => void;
}) {
  const [active, open] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const region = useRef<HTMLDivElement>(null);
  return <div className="ss-entry" ref={region}>
    {!active ? <button type="button" className="ss-launch" ref={trigger} onClick={() => {
      open(true);
      requestAnimationFrame(() => {
        region.current?.querySelector("h2")?.focus({ preventScroll: true });
        region.current?.scrollIntoView({ block: "start" });
      });
    }}>
      <ScanLine size={22}/>Search by screenshot<ChevronRight size={19}/>
    </button> :
      <ScreenshotFinder key={String(gaming)} gaming={gaming}
        library={candidates(saved, Object.values(gameDetails).filter(game => gameStatus[game.id] === "later").reverse(), gaming)}
        close={() => {
        open(false);
        requestAnimationFrame(() => trigger.current?.focus());
      }} actions={item => {
        const saved = "kind" in item ? actions.isSaved(item) : !!gameStatus[item.id];
        return <>
          {"kind" in item ?
            <button type="button" className="ss-primary" onClick={() => actions.onOpen(item)}>View details</button> :
            <MediaDetailButton item={item} className="ss-primary">View details</MediaDetailButton>}
          <button type="button" disabled={saved} onClick={() => "kind" in item ? actions.onSave(item) : playLater(item)}>
            {saved ? <Check size={17}/> : <Bookmark size={17}/>}
            {"kind" in item ? saved ? "Saved" : "Save" : saved ? "In My games" : "Play later"}
          </button>
        </>;
      }} />}
  </div>;
}
