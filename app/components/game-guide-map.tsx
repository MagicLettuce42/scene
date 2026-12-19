"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import type { GuideProgress } from "../../lib/game-guides";
import type { Entry } from "../../lib/game-guide-content";

const full = { x: 404, y: 496, zoom: 1 };
export default function GuideMap({ rows, land, progress, selected, onSelect }: {
  rows: Entry[];
  land: string;
  progress: GuideProgress;
  selected?: Entry;
  onSelect: (entry?: Entry) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState(selected
    ? { x: selected.x!, y: selected.y!, zoom: 8 }
    : full);
  const scale = view.zoom * .98;
  const shape = useMemo(() => typeof Path2D === "function" ? new Path2D(land) : null, [land]);
  const points = useMemo(() => rows.map(entry => ({
    entry, x: 500 + (entry.x! - view.x) * scale, y: 290 + (entry.y! - view.y) * scale,
  })).filter(p => p.x >= 0 && p.x <= 1000 && p.y >= 0 && p.y <= 580), [rows, scale, view]);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#0c2435";
    ctx.fillRect(0, 0, 1000, 580);
    ctx.save();
    ctx.translate(500, 290);
    ctx.scale(scale, scale);
    ctx.translate(-view.x, -view.y);
    if (shape) {
      ctx.fillStyle = "#264840";
      ctx.fill(shape, "evenodd");
      ctx.strokeStyle = "#5b857d";
      ctx.lineWidth = 1.2 / scale;
      ctx.stroke(shape);
    }
    ctx.restore();
    ctx.fillStyle = "#cae2ee";
    ctx.font = "600 24px sans-serif";
    ctx.fillText("N ↑", 22, 41);
    ctx.fillText(view.zoom + "×", 915, 41);
    const dot = (x: number, y: number, radius: number, colour: string) => {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, 2 * Math.PI);
      ctx.fillStyle = colour;
      ctx.fill();
      ctx.strokeStyle = "#081a25";
      ctx.lineWidth = 1.8;
      ctx.stroke();
    };
    const radius = points.length > 850 ? 3 : points.length > 230 ? 4 : 7;
    for (const { entry, x, y } of points) dot(x, y, radius, progress[entry.key] ? "#68cfef" : "#e3ff00");
    const pick = points.find(p => p.entry === selected);
    if (pick) {
      dot(pick.x, pick.y, 18, "#fff");
      dot(pick.x, pick.y, 11, progress[pick.entry.key] ? "#68cfef" : "#e3ff00");
    }
  }, [points, progress, scale, selected, shape, view]);

  function zoom(factor: number) {
    const next = Math.min(16, view.zoom * factor);
    setView(next <= 1 ? full : { x: selected?.x ?? view.x, y: selected?.y ?? view.y, zoom: next });
  }
  return (
    <section className="gg-chart" aria-label="Location map">
      <canvas ref={canvas} width={1000} height={580} aria-label="Location pins. All are also listed below."
        onClick={e => {
          const rect = e.currentTarget.getBoundingClientRect();
          const x = (e.clientX - rect.left) * 1000 / rect.width;
          const y = (e.clientY - rect.top) * 580 / rect.height;
          let distance = 14 * 1000 / rect.width, choice: Entry | undefined;
          for (const point of points) {
            const d = Math.hypot(point.x - x, point.y - y);
            if (d < distance) { choice = point.entry; distance = d; }
          }
          onSelect(choice);
          setView({
            zoom: Math.min(16, view.zoom * 2),
            x: choice?.x ?? Math.max(176, Math.min(632, view.x + (x - 500) / scale)),
            y: choice?.y ?? Math.max(217, Math.min(775, view.y + (y - 290) / scale)),
          });
        }} />
      <div className="gg-tools">
        <button onClick={() => zoom(.5)} disabled={view.zoom <= 1}><Minus size={16} />Zoom out</button>
        <button onClick={() => { setView(full); onSelect(); }}>Fit all</button>
        <button onClick={() => zoom(2)} disabled={view.zoom >= 16}><Plus size={16} />Zoom in</button>
      </div>
      <small>Tap to zoom or select a pin. Blue pins are marked as found. Community pins may overlap.{" "}
        <a href="https://github.com/fbritoferreira/gta6" target="_blank" rel="noreferrer">Open GTA 6 Map</a>
        {" · "}<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>
      </small>
    </section>
  );
}
