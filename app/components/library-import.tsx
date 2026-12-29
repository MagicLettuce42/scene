"use client";

import type { Title } from "../../lib/catalogue";
import { sceneFetch } from "../../lib/auth/client";
import { assertSessionBoundary, sessionBoundary } from "../../lib/auth/session-boundary";
import type { useLibrarySync } from "../../lib/use-library-sync";
import { libraryItems } from "../../lib/scene-shelf";
import { Cover } from "./scene-items";
import LibrarySearch from "./library-search";
import ImportPanel, { type Lookup } from "./import-panel";

export default function LibraryImport({ userId, library }: {
  userId: string; library: ReturnType<typeof useLibrarySync>;
}) {
  const lookup: Lookup = async (row, signal) => {
    const session = sessionBoundary();
    const params = new URLSearchParams({ q: row.name.slice(0, 100), suggest: "1", import: "1" });
    if (row.imdbId) { params.set("imdb", row.imdbId); params.set("kind", row.kind); }
    const response = await sceneFetch("/api/search?" + params, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]), cache: "no-store",
    }, userId);
    if (!response.ok) throw Error("Could not search.");
    const data = await response.json() as { titles: Title[]; message?: string };
    assertSessionBoundary(session);
    if (!Array.isArray(data.titles) || (data.message && !data.titles.length)) throw Error("Search unavailable.");
    return data.titles;
  };
  return <ImportPanel lookup={lookup} entries={library.importEntries}
    waiting={!library.loaded || library.pending > 0 || library.status !== "saved"}
    retry={library.syncNow}
    importedView={(keys, back) => <>
      <h3>Imported titles</h3>
      <LibrarySearch active imported gaming={false} spoilerFree={library.spoilerFree}
        toggle={active => { if (!active) back(); }}
        items={libraryItems(library).filter(item => keys.has(item.key))}
        cover={item => <Cover item={item}/>} />
    </>}
    save={(titles, field) => library.importTitles(titles, field, library.importRevision)} />;
}
