"use client";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

export default function MotionDrawer({
  id, children, summary, onApply, onClose, onReset, serviceOnly,
}: {
  id: string;
  children: ReactNode;
  summary: string;
  onApply: () => void;
  onClose: () => void;
  onReset: () => void;
  serviceOnly: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const startY = useRef<number | null>(null);
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    el.querySelector("h2")?.focus({ preventScroll: true });
    return () => el.close();
  }, []);

  return (
    <dialog
      id={id}
      ref={dialog}
      className="scene-filters"
      aria-labelledby="filters-heading"
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="filters-layout">
        <header
          className="filters-head"
          onPointerDown={event => {
            if (event.pointerType === "touch" && !(event.target as Element).closest("button")) {
              event.currentTarget.setPointerCapture(event.pointerId);
              startY.current = event.clientY;
            }
          }}
          onPointerCancel={() => { startY.current = null; }}
          onPointerUp={event => {
            if (startY.current !== null && event.clientY - startY.current > 55) onClose();
            startY.current = null;
          }}
        >
          <h2 id="filters-heading" tabIndex={-1}>Filters</h2>
          <span role="status">{summary}</span>
          <button type="button" className="filters-close" aria-label="Close filters" onClick={onClose}><X size={21} /></button>
        </header>
        <div className="filters-body">{children}</div>
        <div className="filters-foot">
          <button type="button" className="text-button" onClick={onReset}>Reset filters</button>
          <button type="button" className="button primary" onClick={onApply}>
            {serviceOnly ? "Apply filters" : "Apply extra filters"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
