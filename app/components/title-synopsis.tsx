"use client";

import { useId, useState } from "react";
import { Eye, EyeOff, ChevronDown } from "lucide-react";

export default function TitleSynopsis({ text, hidden }: { text: string; hidden: boolean }) {
  const [shown, setShown] = useState(false);
  const [full, setFull] = useState(false);
  const id = useId();
  if (!text.trim()) return null;
  const long = text.length > 220;
  const intro = long
    ? text
        .slice(0, 217)
        .replace(/\s+\S*$/, "")
        .trimEnd() + "…"
    : text;
  return (
    <section className="film-story">
      {hidden && (
        <button
          className="film-line"
          aria-expanded={shown}
          aria-controls={id}
          onClick={() => setShown(!shown)}
        >
          {shown ? <EyeOff /> : <Eye />}
          {shown ? "Hide synopsis" : "Show synopsis"}
          <ChevronDown className="film-caret" />
        </button>
      )}
      <div id={id} hidden={hidden && !shown}>
        {(!hidden || shown) && (
          <p>
            {full ? text : intro}
            {long && (
              <>
                {" "}
                <button aria-expanded={full} onClick={() => setFull(!full)}>
                  {full ? "Show less" : "Read more"}
                </button>
              </>
            )}
          </p>
        )}
      </div>
    </section>
  );
}
