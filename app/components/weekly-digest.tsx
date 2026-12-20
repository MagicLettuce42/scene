"use client";

import { useEffect, useState } from "react";
import type { Title } from "../../lib/catalogue";
import { sameTitle } from "../../lib/catalogue";
import { libraryItems, localDay } from "../../lib/scene-shelf";
import { weeklyDigest } from "../../lib/weekly-digest";
import type { useLibrarySync } from "../../lib/use-library-sync";
import type { useSceneUpdates } from "./updates-inbox";
import { MediaDetailButton } from "./media-details";
import { useReleaseDates } from "./use-release-dates";
import { DigestSwitch, DigestView } from "./digest-view";

type Props = {
  library: ReturnType<typeof useLibrarySync>;
  updates: ReturnType<typeof useSceneUpdates>;
  onOpen: (title: Title) => void;
  onUpcoming: () => void;
};

export default function WeeklyDigest(props: Props) {
  const { library } = props;
  return <>
    <DigestSwitch enabled={library.weeklyDigest} toggle={library.setWeeklyDigest} />
    {library.weeklyDigest && <LiveDigest {...props} />}
  </>;
}

// Mount calendar lookups only while the member has opted in and opened this view.
function LiveDigest({ library, updates, onOpen, onUpcoming }: Props) {
  const [today, setToday] = useState(() => localDay(new Date()));
  const [revision, retry] = useState(0);
  useEffect(() => {
    const tick = () => setToday(localDay(new Date()));
    const timer = setInterval(tick, 60000);
    window.addEventListener("focus", tick);
    return () => { clearInterval(timer); window.removeEventListener("focus", tick); };
  }, []);
  const hidden = library.feedback.filter(row => row.hidden).map(row => row.title);
  const items = libraryItems(library).filter(item => item.group !== "Finished" &&
    (!("title" in item) || !hidden.some(title => sameTitle(item.title, title))));
  const releases = useReleaseDates(items, today, library.selected, revision);
  const digest = weeklyDigest({
    today, items, hidden, dates: releases.dates, updates: updates.digestRows,
    history: library.history, historyOff: library.historyOff,
  });
  return <DigestView digest={digest}
    busy={updates.busy || releases.busy}
    partial={!!releases.partial || !!updates.errors.length || !!updates.partialPeople}
    more={releases.more}
    refresh={() => { retry(n => n + 1); updates.refreshDigest(); }}
    renderLink={(row, children) => {
      const { item, title } = row;
      if (item?.format === "game" || item?.format === "manga") {
        return <MediaDetailButton className="wd-entry" label={row.name + ", " + row.details.join(", ") + ", " + row.date}
          item={item.format === "game" ? item.game : item.manga}>{children}</MediaDetailButton>;
      }
      return <button type="button" className="wd-entry" onClick={() => title ? onOpen(title) : onUpcoming()}>{children}</button>;
    }} />;
}
