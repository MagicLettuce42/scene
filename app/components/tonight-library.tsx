"use client";

import { useEffect, useState } from "react";
import { ChevronDown, Moon } from "lucide-react";
import { sameTitle } from "../../lib/catalogue";
import { screenCandidates } from "../../lib/evening-plans";
import { localDay, type ShelfItem } from "../../lib/scene-shelf";
import { allowedFormats, tonightChange, tonightOptions } from "../../lib/tonight-library";
import { useSeriesLookup } from "./resume-series";
import { Cover, type HubProps } from "./scene-items";
import { TonightBoard } from "./tonight-board";

type Props = Pick<HubProps, "library" | "notice"> & { items: ShelfItem[]; today: string };

function ActiveTonight({ library, items, today, notice }: Props) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = setInterval(tick, 30000);
    window.addEventListener("focus", tick);
    return () => { clearInterval(timer); window.removeEventListener("focus", tick); };
  }, []);
  const formats = allowedFormats(library);
  const series = formats.includes("series") ? screenCandidates(items, library, now)
    .filter(({ item }) => item.format === "series")
    .map(({ item }) => ({ ...item, progress: item.progress ||
      library.progressEntries.find(e => sameTitle(e.title, item.title))?.progress || { tracking: false, episodes: {} } })) : [];
  const { summaries, loading } = useSeriesLookup(series, today, 0, 12);
  return <TonightBoard formats={formats} date={today} loading={loading}
    booked={Object.values(library.plans).includes(today)}
    options={tonightOptions(items, library, summaries, now)}
    cover={item => <Cover item={item}/>}
    confirm={(pick, duration, budget) => {
      const current = new Date();
      if (localDay(current) !== today) return false;
      const { screens, sessions } = tonightOptions(items, library, summaries, current);
      if ("title" in pick.item
        ? !screens.some(p => p.key === pick.key && p.service === pick.service && p.minutes === duration && !p.estimated)
        : !sessions.some(item => item.key === pick.key)) {
        setNow(current);
        return false;
      }
      const change = tonightChange(pick, today, duration, budget);
      if (!change || !library.scheduleEvenings([change])) return false;
      notice(pick.item.name + " added to tonight");
      return true;
    }}/>;
}

export default function TonightLibrary(props: Props) {
  const [open, setOpen] = useState(false);
  if (!allowedFormats(props.library).length) return null;
  return <div className="tn-entry">
    <button className="tn-trigger" aria-expanded={open} onClick={() => setOpen(!open)}>
      <Moon size={19}/><span>What fits tonight?</span><ChevronDown size={18}/>
    </button>
    {open && <ActiveTonight key={props.today} {...props}/>}
  </div>;
}
