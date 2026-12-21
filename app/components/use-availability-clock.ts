"use client";

import { useEffect, useState } from "react";

// Re-evaluate saved listings while the screen is open and when the app resumes.
// This clock never requests data or writes to the member's library.
export function useAvailabilityClock(active = true) {
  const [time, setTime] = useState(() => new Date());
  useEffect(() => {
    if (!active) return;
    const tick = () => { if (!document.hidden) setTime(new Date()); };
    tick();
    const timer = setInterval(tick, 30000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("pageshow", tick);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("pageshow", tick);
      window.removeEventListener("focus", tick);
    };
  }, [active]);
  return time;
}
