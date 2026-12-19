"use client";

import { BookOpen, Film, Gamepad2, Pause, Play, Tv } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import SceneWordmark from "./scene-wordmark";

export default function SignInArt({ enabled }: { enabled: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false);

  // Keep the static image while checking the session and for people who opt out.
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");
    const connection = (navigator as Navigator & { connection?: EventTarget & { saveData?: boolean } }).connection;
    function update() {
      const allowed = enabled && motion.matches && !connection?.saveData;
      const size = window.matchMedia("(max-width: 900px)").matches ? "mobile" : "desktop";
      setSrc(allowed ? `/branding/scene-rain-${size}.mp4` : null);
      if (!allowed) setReady(false);
    }
    update();
    motion.addEventListener("change", update);
    connection?.addEventListener("change", update);
    return () => {
      motion.removeEventListener("change", update);
      connection?.removeEventListener("change", update);
    };
  }, [enabled]);

  useEffect(() => {
    const clip = video.current;
    if (!clip) return;
    let active = true;
    function syncPlayback() {
      if (!clip) return;
      if (document.hidden || paused) {
        clip.pause();
        return;
      }
      clip.muted = true;
      clip.play().catch(() => {
        if (active && !document.hidden) setSrc(null);
      });
    }
    syncPlayback();
    document.addEventListener("visibilitychange", syncPlayback);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", syncPlayback);
      clip.pause();
    };
  }, [src, paused]);

  return (
    <div className="entry-stage">
      <div className="entry-panorama" aria-hidden="true">
        <img width={1774} height={887} src="/branding/scene-cinema.webp" alt="" fetchPriority="high" />
        {src && (
          <video
            ref={video}
            src={src}
            muted
            loop
            playsInline
            disablePictureInPicture
            tabIndex={-1}
            data-ready={ready || undefined}
            onPlaying={() => setReady(true)}
            onError={() => setSrc(null)}
          />
        )}
      </div>
      <SceneWordmark />
      {src && (ready || paused) && (
        <button
          type="button"
          className="entry-playback"
          aria-label={paused ? "Play background animation" : "Pause background animation"}
          onClick={() => setPaused(value => !value)}
        >
          {paused ? <Play size={16} fill="currentColor" /> : <Pause size={16} fill="currentColor" />}
        </button>
      )}
      <div className="entry-caption">
        <p>Find your next<br /><em>favourite.</em></p>
        <ul>
          <li><Film /> Films</li>
          <li><Tv /> TV series</li>
          <li><Gamepad2 /> Games</li>
          <li><BookOpen /> Manga</li>
        </ul>
      </div>
    </div>
  );
}
