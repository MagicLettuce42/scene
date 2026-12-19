"use client";

import { useEffect, useRef, useState } from "react";
import SceneWordmark from "./scene-wordmark";

export default function SceneHomeButton({ onHome }: { onHome: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  const [ready, setReady] = useState(false);
  const [replay, setReplay] = useState(0);

  useEffect(() => {
    const image = button.current?.querySelector("img");
    if (!image) return;
    // Give WebKit a paint with the loaded wordmark before starting the turn.
    let frame = 0;
    const start = () => {
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => setReady(true));
      });
    };
    if (image.complete) start();
    else image.addEventListener("load", start, { once: true });
    return () => {
      image.removeEventListener("load", start);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <button
      ref={button}
      type="button"
      className="brand"
      aria-label="Scene home"
      onClick={() => {
        setReplay(count => count + 1);
        onHome();
      }}
    >
      {/* Restart only the artwork. The button keeps its focus and hit area. */}
      <span
        key={replay}
        className="scene-home-logo"
        aria-hidden="true"
        data-play={replay ? "replay" : ready ? "entry" : undefined}
      >
        <SceneWordmark decorative />
        <span className="scene-home-shine" />
      </span>
    </button>
  );
}
