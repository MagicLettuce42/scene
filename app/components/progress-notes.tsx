"use client";

import { useImperativeHandle, useRef, useState, type Ref } from "react";
import { Bookmark, Check, ChevronLeft, ChevronRight, Eye, EyeOff, LockKeyhole, Pencil, Plus, Trash2 } from "lucide-react";
import { checkpointLength, cleanPoint, maxProgressNotes, noteKey, noteLength, notesFor, positionLabel,
  type NotePoint, type NoteTarget, type ProgressNote } from "../../lib/progress-notes";
import type { useLibrarySync } from "../../lib/use-library-sync";

export type NotesLibrary = Pick<ReturnType<typeof useLibrarySync>, "progressNotes" | "setProgressNote" | "spoilerFree">;
export type NoteHandle = { episode: (season: number, episode: number) => void };
type Props = { target: NoteTarget; library: NotesLibrary; ref?: Ref<NoteHandle> };
type Draft = { original?: ProgressNote; season?: number; episode?: number };

export default function ProgressNotes(props: Props) {
  const { target, library } = props;
  return <Notebook key={target.kind + ":" + target.id + ":" + library.spoilerFree} {...props} />;
}

function Notebook({ target, library, ref }: Props) {
  const root = useRef<HTMLElement>(null);
  const notes = notesFor(target, library.progressNotes);
  const [selected, select] = useState("");
  const [draft, edit] = useState<Draft | null>(null);
  const [revealed, reveal] = useState("");
  const [deleting, confirm] = useState("");
  const [error, warn] = useState("");
  const index = Math.max(0, notes.findIndex(n => noteKey(n.point) === selected));
  const current = notes[index];
  const key = current && noteKey(current.point);
  const version = current ? JSON.stringify([key, current.text]) : "";
  const hidden = library.spoilerFree && revealed !== version;
  const subject = target.kind === "episode" ? "episode" : target.kind === "chapter" ? "chapter" : "checkpoint";
  const placeholder = target.kind === "episode" ? "Paused at 24:10. Pick up at the station."
    : target.kind === "chapter" ? "Page 14, just before the match." : "Next time, take the lift back to the workshop.";

  function go(next: string) {
    select(next);
    edit(null);
    reveal("");
    confirm("");
    warn("");
  }
  function start(next: Draft) {
    edit(next);
    confirm("");
    warn("");
  }
  useImperativeHandle(ref, () => ({
    episode(season, episode) {
      const match = notes.find(({ point: p }) => p.kind === "episode" && p.season === season && p.episode === episode);
      if (draft) warn("Save or cancel your current note before switching episodes.");
      else if (match) go(noteKey(match.point));
      else start({ season, episode });
      root.current?.focus({ preventScroll: true });
      root.current?.scrollIntoView({ block: "center" });
    },
  }));

  function save(point: NotePoint, text: string | null) {
    const identity = noteKey(point);
    const stored = notes.find(n => noteKey(n.point) === identity);
    if (text !== null && draft?.original?.text !== stored?.text) {
      warn(draft?.original ? "This note changed on another device. Cancel to read the latest version."
        : "There’s already a note here. Choose another " + subject + " or edit the existing note.");
      return;
    }
    if (!stored && library.progressNotes.length >= maxProgressNotes) {
      warn("Delete an old progress note to make room.");
      return;
    }
    if (!library.setProgressNote(point, text)) {
      warn("Couldn’t save this change. Try again.");
      return;
    }
    go(text === null ? "" : identity);
  }

  return (
    <section className="progress-notes" aria-label="Where Was I?" ref={root} tabIndex={-1}>
      <div className="pn-top">
        <strong><Bookmark size={18} aria-hidden="true" />Where was I?</strong>
        <span><LockKeyhole size={13} aria-hidden="true" />Private</span>
      </div>
      {draft ? (
        <form className="pn-form" onSubmit={event => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const { kind, id } = target;
          const point = draft.original?.point ?? cleanPoint(kind === "episode"
            ? { kind, id, season: Number(data.get("season")), episode: Number(data.get("episode")) }
            : kind === "chapter" ? { kind, id, chapter: Number(data.get("chapter")) }
            : { kind, id, checkpoint: data.get("checkpoint") });
          const text = String(data.get("note") || "").trim();
          if (!point || !text) { warn("Enter a valid " + subject + " and a note."); return; }
          save(point, text);
        }}>
          {draft.original ? <strong className="pn-position">{positionLabel(draft.original.point)}</strong> :
            target.kind === "episode" ? (
              <div className="pn-numbers">
                <label>Season<input type="number" inputMode="numeric" min="0" max="1000" name="season" required
                  defaultValue={draft.season ?? 1} /></label>
                <label>Episode<input type="number" inputMode="numeric" min="1" max="10000" name="episode" required
                  defaultValue={draft.episode ?? 1} /></label>
              </div>
            ) : target.kind === "chapter" ? (
              <label>Chapter<input type="number" name="chapter" inputMode="decimal" min="0.1" max="100000" step="0.1"
                required defaultValue={target.read || 1} /></label>
            ) : (
              <label>Checkpoint<input name="checkpoint" placeholder="e.g. North tower" autoComplete="off" maxLength={checkpointLength} required /></label>
            )}
          <label>Progress note<textarea name="note" rows={3} maxLength={noteLength} required
            defaultValue={draft.original?.text} placeholder={placeholder} /></label>
          <div className="pn-controls">
            <button type="button" onClick={() => { edit(null); warn(""); }}>Cancel</button>
            <button className="pn-save" type="submit"><Check size={17} />Save note</button>
          </div>
        </form>
      ) : current ? (
        <>
          <div className="pn-page" aria-live="polite">
            <div className="pn-meta">
              <strong className="pn-position">{hidden && target.kind === "game" ? "Game checkpoint" : positionLabel(current.point)}</strong>
              {notes.length > 1 && <span>{index + 1} of {notes.length}</span>}
            </div>
            {hidden ? <button className="pn-reveal" type="button" onClick={() => reveal(version)}><Eye size={17} />Show note</button>
              : <p className="pn-text">{current.text}</p>}
          </div>
          {deleting === version ? (
            <div className="pn-remove">
              <span>Delete this note? Your progress stays the same.</span>
              <div className="pn-controls">
                <button type="button" onClick={() => confirm("")}>Keep note</button>
                <button type="button" onClick={() => save(current.point, null)}>Confirm deletion</button>
              </div>
            </div>
          ) : (
            <div className="pn-tools">
              <button type="button" onClick={() => start({})}><Plus size={17} />Add note</button>
              {!hidden && <>
                <button type="button" aria-label="Edit note" onClick={() => start({ original: current })}><Pencil size={17} /></button>
                <button type="button" aria-label="Delete note" onClick={() => confirm(version)}><Trash2 size={17} /></button>
                {library.spoilerFree && <button type="button" aria-label="Hide note" onClick={() => reveal("")}><EyeOff size={17} /></button>}
              </>}
              {notes.length > 1 && <div className="pn-paging">
                <button type="button" aria-label="Previous note" onClick={() => go(noteKey(notes[(index + notes.length - 1) % notes.length].point))}><ChevronLeft size={19} /></button>
                <button type="button" aria-label="Next note" onClick={() => go(noteKey(notes[(index + 1) % notes.length].point))}><ChevronRight size={19} /></button>
              </div>}
            </div>
          )}
        </>
      ) : (
        <div className="pn-empty">
          <span>Leave yourself a reminder for this {subject}.</span>
          <button type="button" onClick={() => start({})}><Plus size={17} />Add note</button>
        </div>
      )}
      {error && <div className="pn-error" role="alert">{error}</div>}
    </section>
  );
}
