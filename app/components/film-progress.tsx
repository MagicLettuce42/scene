"use client";

import { useState } from "react";
import { Bookmark, Check, ChevronRight, Eye, EyeOff, LockKeyhole, Pencil, Trash2 } from "lucide-react";
import { sameTitle, type Title } from "../../lib/catalogue";
import { filmTime, maxFilmMinutes, maxFilmNote, remainingFilmTime, type FilmPlace } from "../../lib/film-progress";
import { findFeedback } from "../../lib/preferences";
import type { useLibrarySync } from "../../lib/use-library-sync";

type Props = {
  library: Pick<ReturnType<typeof useLibrarySync>, "filmPlaces" | "feedback" | "spoilerFree" | "setFilmPlace">;
  title: Title;
};

export default function FilmProgress({ library, title }: Props) {
  const flags = findFeedback(library.feedback, title);
  if (title.kind !== "movie" || flags?.watched || flags?.hidden) return null;
  const place = library.filmPlaces.find(row => sameTitle(row.title, title))?.place;
  // Drop drafts and reveal state on title, privacy or synced position changes.
  return <Editor key={JSON.stringify([title.id, library.spoilerFree, place])} {...{ title, place, library }} />;
}

function Editor({ title, place, library }: Props & { place?: FilmPlace }) {
  const [editing, edit] = useState(false);
  const [deleting, confirm] = useState(false);
  const [revealed, reveal] = useState(false);
  const [hours, setHours] = useState("");
  const [minutes, setMinutes] = useState("");
  const [note, setNote] = useState("");
  const [error, warn] = useState("");
  const hidden = library.spoilerFree && !!place?.note && !revealed;
  const runtime = title.runtime || null;
  const total = Number(hours) * 60 + Number(minutes);
  const at = editing ? total : place?.minutes || 0;
  const left = remainingFilmTime(at, runtime);
  const invalid = !/^\d{0,2}$/.test(hours) || !/^\d{0,2}$/.test(minutes) || Number(minutes) > 59;
  function begin() {
    setHours(place ? String(Math.floor(place.minutes / 60)) : "");
    setMinutes(place ? String(place.minutes % 60).padStart(2,"0") : "");
    setNote(place?.note || "");
    confirm(false); edit(true); warn("");
  }
  function save(next: FilmPlace | null) {
    if (next) {
      if (invalid || total < 1 || total > maxFilmMinutes) return warn("Enter a position of at least 1 minute. Minutes must be between 0 and 59.");
      if (runtime && total >= runtime) return warn("Choose a point before the end of the film, or mark it watched.");
    }
    if (!library.setFilmPlace(title, next)) return warn("Couldn’t update your bookmark. Check your library and try again.");
    edit(false); confirm(false); reveal(false); warn("");
  }
  const privacy = hidden || (library.spoilerFree && place?.note) ?
    <button type="button" onClick={() => reveal(!revealed)}>
      {hidden ? <Eye size={16}/> : <EyeOff size={16}/>}{hidden ? "Reveal note" : "Hide note"}
    </button> : null;

  if (!place && !editing) return (
    <button type="button" className="film-place fp-start" onClick={begin}>
      <Bookmark size={19}/><span>Save my place</span><ChevronRight size={18}/>
    </button>
  );
  return <section className="film-place fp-panel" aria-label="Film progress">
    <div className="fp-line">
      <strong><Bookmark size={17} fill="currentColor"/>{editing ? "Where did you pause?" : "My place"}</strong>
      {!editing && <button type="button" onClick={begin}><Pencil size={15}/>Edit</button>}
    </div>
    {editing ? <div className="fp-time">
      <label>Hours<input inputMode="numeric" autoComplete="off" placeholder="0" maxLength={2} value={hours}
        onChange={e => { setHours(e.target.value); warn(""); }}/></label>
      <span aria-hidden="true">:</span>
      <label>Minutes<input inputMode="numeric" autoComplete="off" placeholder="00" maxLength={2} value={minutes}
        onChange={e => { setMinutes(e.target.value); warn(""); }}/></label>
    </div> : <div className="fp-line fp-position">
      <b>Paused at {filmTime(at)}</b>{left && <span>{filmTime(left)} left</span>}
    </div>}
    {runtime && runtime > 1 && !invalid && at < runtime &&
      <div className="fp-track">
        <progress max={runtime} value={at} aria-label="Film progress in minutes"/>
        {editing && <div className="fp-line"><span>{at && left ? filmTime(left) + " left" : "Start"}</span>
          <span>{filmTime(runtime)} total</span></div>}
      </div>}
    {editing ? <>
      {hidden ? privacy : <label className="fp-note"><span><LockKeyhole size={14}/> Private note (optional)</span>
        <textarea value={note} maxLength={maxFilmNote} rows={2} placeholder="A detail to remember when you come back…"
          onChange={e => setNote(e.target.value)}/></label>}
      <div className="fp-line fp-actions">
        <button type="button" onClick={() => {edit(false); reveal(false); warn("");}}>Cancel</button>
        <button type="button" className="fp-primary" onClick={() => save({ minutes:total, note:note.trim() })}>
          <Check size={17}/>Save my place
        </button>
      </div>
    </> : <>
      {place?.note && !hidden && <p className="fp-copy">{place.note}</p>}
      {deleting ? <>
        <p>Clear this position and its private note?</p>
        <div className="fp-line"><button type="button" onClick={() => confirm(false)}>Keep it</button>
          <button type="button" onClick={() => save(null)}>Clear my place</button></div>
      </> : <div className="fp-line">
        {privacy || <span><LockKeyhole size={13}/>Private</span>}
        <button type="button" onClick={() => confirm(true)}><Trash2 size={15}/>Clear</button>
      </div>}
    </>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
