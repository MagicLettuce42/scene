"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, SlidersHorizontal, Play, BookOpen, Gamepad2 } from "lucide-react";
import { titleEndpoint, type Title } from "../../lib/catalogue";
import { cachedJSON } from "../../lib/client-cache";
import type { ShelfItem } from "../../lib/scene-shelf";
import { Cover } from "./scene-items";

const labels = { movie: "Film", series: "TV series", manga: "Manga", game: "Game" };

// Older saved titles may only have a poster. Resolve just the active card, without
// opening the details dialog or writing a refresh to the user's library.
function useShelfBackdrop(item: ShelfItem) {
  const title = "title" in item ? item.title : null;
  const url = title && item.group === "Saved" && !title.backdrop ? titleEndpoint(title) : "";
  const [result, setResult] = useState<{ url: string; backdrop: string | null }>();
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      controller.abort();
      setResult({ url, backdrop: null });
    }, 5000);
    cachedJSON<{ title: Title }>(url, controller.signal)
      .then(({ title }) => {
        if (!controller.signal.aborted) setResult({ url, backdrop: title.backdrop || null });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ url, backdrop: null });
      })
      .finally(() => window.clearTimeout(timer));
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [url]);
  return {
    backdrop: title?.backdrop || (result?.url === url ? result.backdrop : null),
    pending: !!url && result?.url !== url,
  };
}

function Artwork({ item }: { item: ShelfItem }) {
  const [failed, setFailed] = useState<string[]>([]);
  const { backdrop, pending } = useShelfBackdrop(item);
  const poster =
    "title" in item ? item.title.poster : item.format === "game" ? item.game.wideImage || item.game.image : item.manga.poster;
  const wide = backdrop && !failed.includes(backdrop) ? backdrop : null;
  const src = wide || (poster && !failed.includes(poster) ? poster : null);
  return (
    <>
      {src && (
        <img
          className="cinema-glow"
          alt=""
          src={src}
          referrerPolicy="no-referrer"
          onError={() => setFailed((prev) => [...prev, src])}
        />
      )}
      {wide ? (
        <img
          alt=""
          className="cinema-still"
          referrerPolicy="no-referrer"
          src={wide}
          fetchPriority="high"
          onError={() => setFailed((prev) => [...prev, wide])}
        />
      ) : !pending && (
        <span className="cinema-poster">
          <Cover item={item} priority />
        </span>
      )}
    </>
  );
}

type Props = {
  items: ShelfItem[];
  index: number;
  choose: (key: string) => void;
  open: () => void;
  customise: () => void;
  heading: string;
  children: ReactNode;
};

export default function CinemaShelf({ items, index, choose, open, customise, heading, children }: Props) {
  const current = items[index];
  const rail = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const Icon = current.format === "manga" ? BookOpen : current.format === "game" ? Gamepad2 : Play;
  const step = (by: number) => choose(items[(index + items.length + by) % items.length].key);
  useEffect(() => {
    const list = rail.current,
      active = list?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (!list || !active) return;
    const dx = active.getBoundingClientRect().left - list.getBoundingClientRect().left;
    if (dx < 0 || dx + active.offsetWidth > list.clientWidth)
      list.scrollLeft += dx + (active.offsetWidth - list.clientWidth) / 2;
  }, [index, current.key]);
  return (
    <section
      className="cinema-shelf"
      aria-label={heading}
      aria-roledescription="carousel"
      onKeyDown={(e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        const delta = e.key === "ArrowLeft" ? -1 : 1;
        step(delta);
        if (rail.current?.contains(e.target as Node))
          rail.current
            .querySelectorAll("button")
            [(index + items.length + delta) % items.length]?.focus({ preventScroll: true });
      }}
    >
      <div
        className="cinema-stage"
        onPointerDown={(e) => {
          if (e.isPrimary) {
            swiped.current = false;
            touch.current = { x: e.clientX, y: e.clientY };
          }
        }}
        onPointerCancel={() => (touch.current = null)}
        onPointerUp={(e) => {
          if (!touch.current || !e.isPrimary) return;
          const dx = e.clientX - touch.current.x,
            dy = e.clientY - touch.current.y;
          touch.current = null;
          if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) && items.length > 1) {
            swiped.current = true;
            step(dx < 0 ? 1 : -1);
          }
        }}
        onClickCapture={(e) => {
          if (e.detail && swiped.current) {
            swiped.current = false;
            e.stopPropagation();
          }
        }}
      >
        <button className="cinema-art" aria-label={"Open " + current.name} onClick={open}>
          <Artwork key={current.key} item={current} />
        </button>
        <div className="cinema-top">
          <h1>
            <Icon size={15} fill={Icon === Play ? "currentColor" : "none"} />
            {heading}
          </h1>
          <button aria-label="Customise home" onClick={customise}>
            <SlidersHorizontal size={19} />
          </button>
        </div>
        <div className="cinema-caption">
          <span>
            {labels[current.format]}
            {"title" in current && current.title.year ? "  ·  " + current.title.year : ""}
          </span>
          {children}
        </div>
        {items.length > 1 && (
          <div className="cinema-step">
            <button aria-label="Previous title" onClick={() => step(-1)}>
              <ChevronLeft size={20} />
            </button>
            <span aria-hidden="true">
              {index + 1} / {items.length}
            </span>
            <button aria-label="Next title" onClick={() => step(1)}>
              <ChevronRight size={20} />
            </button>
          </div>
        )}
      </div>
      {items.length > 1 && (
        <div className="cinema-rail" ref={rail}>
          {items.map((item) => (
            <button
              key={item.key}
              aria-label={"Go to " + item.name}
              aria-pressed={current.key === item.key}
              onClick={() => choose(item.key)}
            >
              <span className="cinema-thumb">
                <Cover item={item} />
              </span>
              <span>
                <strong>{item.name}</strong>
                <small>{labels[item.format]}</small>
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
