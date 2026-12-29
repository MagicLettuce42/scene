"use client";
import { useRef, useState, type ReactNode } from "react";
import { ArrowRight, BookOpen, BookmarkPlus, CircleMinus, Gamepad2, Undo2 } from "lucide-react";
import type { PickItem, SimilarPick } from "../../lib/similar-picks";

type Props = {
  kind: "games" | "manga";
  matches: SimilarPick[];
  dismissed: string[];
  onDismiss: (key: string, value: boolean) => boolean;
  onSave: (item: PickItem) => void;
  onViewAll: () => void;
  detail: (item: PickItem, content: ReactNode) => ReactNode;
  artwork: (item: PickItem) => ReactNode;
  children: ReactNode;
};

export default function SimilarPicks({ kind, matches, dismissed, onDismiss, onSave, onViewAll, detail, artwork, children }: Props) {
  const [last, setLast] = useState<{ key: string; name: string } | null>(null);
  const [error, setError] = useState(false);
  const section = useRef<HTMLElement>(null);
  const game = kind === "games";
  const Icon = game ? Gamepad2 : BookOpen;
  const save = game ? "Play later" : "Want to read";
  const heading = game ? "Games for you" : "Manga picks";
  const personal = matches.length > 0;
  const hidden = last && dismissed.includes(last.key) ? last : null;

  function change(key: string, name: string, hide: boolean) {
    if (!onDismiss(key, hide)) {
      setError(true);
      return;
    }
    setError(false);
    setLast(hide ? { key, name } : null);
    requestAnimationFrame(() => {
      const shelf = section.current;
      const target = hide ? shelf?.querySelector<HTMLButtonElement>(".sp-notice button")
        : Array.from(shelf?.querySelectorAll<HTMLButtonElement>(".sp-hide") || []).find(b => b.dataset.key === key);
      (target || shelf)?.focus({ preventScroll: true });
    });
  }

  return <section ref={section} className="discover-section sp-shelf" aria-label={heading} tabIndex={-1}>
    <div className="sp-head">
      <div>
        {personal && <div className="sp-kicker"><Icon size={16}/>{heading}</div>}
        <h3>{personal ? "More like this" : heading}</h3>
      </div>
      <button onClick={onViewAll} aria-label={game ? "View all games" : "View all manga"}>View all <ArrowRight size={16}/></button>
    </div>
    {hidden && <div className="sp-notice" role="status">
      <span>Hidden from picks · {hidden.name}</span>
      <button onClick={() => change(hidden.key, hidden.name, false)}><Undo2 size={16}/>Undo</button>
    </div>}
    {error && <p role="alert">Couldn’t update this pick. Please try again.</p>}
    {personal ? <div className="sp-row">
      {matches.map(({ key, item, source, reason }) => (
        <article key={key} className="sp-card">
          {detail(item, <>
            <span className={game ? "sp-art" : "sp-art sp-book"}>{artwork(item)}</span>
            <span className="sp-body">
              <span className="sp-reason">{reason}</span>
              <strong>{item.name}</strong>
              {"edition" in item && item.edition && <small>{item.edition}</small>}
              <span className="sp-why">Because you finished <b>{source}</b></span>
            </span>
          </>)}
          <div className="sp-actions">
            <button className="sp-save" aria-label={`Add ${item.name} to ${save}`} onClick={() => onSave(item)}>
              <BookmarkPlus size={17}/>{save}
            </button>
            <button className="sp-hide" data-key={key} aria-label={"Dismiss " + item.name} title="Not for me"
              onClick={() => change(key, item.name, true)}><CircleMinus size={19}/></button>
          </div>
        </article>
      ))}
    </div> : children}
  </section>;
}
