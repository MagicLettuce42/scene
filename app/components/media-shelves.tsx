"use client";
import { useEffect, useState } from "react";
import { sceneFetch } from "../../lib/auth/client";
import type { Game, GameCollection, GamePlatform, GameStatus } from "../../lib/gaming-state";
import type { Manga, MangaCollection, MangaProgress } from "../../lib/manga-state";
import { gameShelf, mangaShelf } from "../../lib/similar-picks";
import GameSearchCard from "./game-search-card";
import GameArtwork from "./game-artwork";
import { MangaCover, MediaDetailButton } from "./media-details";
import SimilarPicks from "./similar-picks";

type Props = {
  kind: "manga" | "reading" | "games";
  collection: MangaCollection;
  onManga: (m: Manga, p: Partial<MangaProgress> | null) => void;
  onViewAll: () => void;
  onGame: (id: string, s: GameStatus | null) => void;
  gameCollection: GameCollection;
  gameDetails: Record<string, Game>;
  gamingEnabled: boolean;
  platforms: GamePlatform[];
  personal: boolean;
  dismissed: string[];
  onDismiss: (key: string, value: boolean) => boolean;
};

export default function MediaShelf({
  kind, collection, onManga, onViewAll, onGame, gameCollection, gameDetails,
  gamingEnabled, platforms, personal, dismissed, onDismiss,
}: Props) {
  const [items, setItems] = useState<Manga[]>([]), [error, setError] = useState(""),
    [busy, setBusy] = useState(kind === "manga"), [retry, setRetry] = useState(0);
  useEffect(() => {
    if (kind !== "manga") return;
    const ac = new AbortController();
    sceneFetch("/api/manga", { signal: AbortSignal.any([ac.signal, AbortSignal.timeout(20000)]), cache: "no-store" })
      .then(async r => {
        const data = await r.json() as {manga?: Manga[]};
        if (!r.ok || !Array.isArray(data.manga)) throw Error();
        if (!ac.signal.aborted) setItems(data.manga);
      }).catch(() => {
        if (!ac.signal.aborted) setError("Manga picks could not load. Your saved reading list is still available.");
      }).finally(() => { if (!ac.signal.aborted) setBusy(false); });
    return () => ac.abort();
  }, [kind, retry]);

  function mangaRow(shown: Manga[]) {
    return shown.length ? <div className="discovery-row">{shown.map(m =>
      <article className="title-card manga-shelf-card" key={m.id}>
        <MediaDetailButton className="manga-shelf-art" item={m}><MangaCover manga={m}/></MediaDetailButton>
        <h4>{m.name}</h4>
        {collection[m.id] ? <p className="fine-print">
          {collection[m.id].progress.chapters} chapters · {collection[m.id].progress.volumes} volumes read
        </p> : <button className="text-button" onClick={() => onManga(m, {status:"planned"})}>+ Want to read</button>}
      </article>)}</div>
      : <p className="section-empty">{kind === "reading" ? "Add manga to your reading list to see it here."
        : "No new picks in this batch. View all to explore more manga."}</p>;
  }

  if (kind === "reading") {
    const reading = Object.values(collection).filter(e => e.progress.status === "reading" || e.progress.status === "planned");
    return <section className="discover-section media-shelf">
      <div className="discover-heading">
        <div><h3>Continue reading manga</h3><p>Your reading progress, at a glance.</p></div>
        <button className="text-button" onClick={onViewAll}>View all →</button>
      </div>
      {mangaRow(reading.map(e => e.manga).slice(0, 5))}
    </section>;
  }
  if (kind === "games" && !gamingEnabled) return null;
  const gamePicks = kind === "games" && gameShelf(gamingEnabled, platforms, gameCollection, gameDetails, dismissed, personal);
  const readingPicks = kind === "manga" && mangaShelf(items, collection, dismissed, personal);
  return <SimilarPicks {...{kind, dismissed, onDismiss, onViewAll}}
    matches={gamePicks ? gamePicks.matches : readingPicks ? readingPicks.matches : []}
    detail={(item, content) => <MediaDetailButton className="sp-detail" item={item}>{content}</MediaDetailButton>}
    artwork={item => "sourceUrl" in item ? <GameArtwork game={item} decorative/> : <MangaCover manga={item}/>}
    onSave={item => "sourceUrl" in item ? onGame(item.id, "later") : onManga(item, {status:"planned"})}>
    {gamePicks ? (gamePicks.general.length
      ? <div className="discovery-row">{gamePicks.general.map(game =>
          <GameSearchCard key={game.id} game={game} collection={gameCollection} onStatus={onGame}/>)}</div>
      : <p className="section-empty">No new picks for these platforms. View all to browse more games.</p>)
      : busy ? <p role="status">Finding manga…</p>
      : error ? <div className="error-notice" role="alert">{error}<button onClick={() => {setBusy(true); setError(""); setRetry(n => n + 1);}}>Retry</button></div>
      : readingPicks && mangaRow(readingPicks.general)}
  </SimilarPicks>;
}
