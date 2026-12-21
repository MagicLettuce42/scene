import { sceneFetch } from "./auth/client";
import { artwork, stillId, type Item } from "./screenshot-catalogue";
import { compareFrames, readFrame, type Reference } from "./screenshot-match";

export const batchSize = 9;
const allowed = /^https:\/\/(?:image\.tmdb\.org\/t\/p\/w(?:185|300)|images\.igdb\.com\/igdb\/image\/upload\/t_(?:cover_big|screenshot_med))\/[A-Za-z0-9_-]{1,110}\.jpg$/;
const maxBytes = 750_000;

// Never send image data or descriptors. Each authenticated request uses at
// most three public IDs. Use the title backdrop when extra stills are offline.
async function thumbnails(items: Item[], signal: AbortSignal, visual: boolean) {
  const params = new URLSearchParams();
  items.forEach(item => params.append("id", stillId(item)!));
  const result = await sceneFetch("/api/search/frames?" + params, { signal })
    .then(async r => r.ok ? (await r.json() as { frames?: Record<string, unknown> }).frames : null)
    .catch(() => null);
  return items.flatMap(item => {
    const poster = artwork(item)?.replace("/t/p/w500/", "/t/p/w185/");
    const backdrop = "kind" in item && item.backdrop?.replace("/t/p/w780/", "/t/p/w300/");
    const extra = result?.[stillId(item)!];
    const stills = Array.isArray(extra) ? extra.slice(0,4) : [];
    const images = visual ? [backdrop, ...stills, poster] : [poster, backdrop, ...stills];
    const unique = new Set(images.filter((src): src is string => typeof src === "string" && allowed.test(src)));
    return [...unique].slice(0, visual ? 3 : 6).map(src => ({ id: item.id, src }));
  });
}

// A plain fade to black or a blank menu should not identify a dark scene.
export function hasDetail(grid: Uint8Array) {
  const count = grid.length / 3;
  let variation = 0;
  for (let c = 0; c < 3; c++) {
    let sum = 0, squares = 0;
    for (let i = c; i < grid.length; i += 3) {
      sum += grid[i];
      squares += grid[i] ** 2;
    }
    variation += squares / count - (sum / count) ** 2;
  }
  return variation >= 3 * 12 ** 2;
}

export async function compareResults(grid: Uint8Array, items: Item[], signal: AbortSignal,
  options?: { mode: "stills"; progress: (finished: number, total: number) => void }) {
  const visual = options?.mode === "stills";
  const chosen = items.filter(stillId)
    .slice(0, visual ? batchSize : 3);
  const reader = new AbortController();
  const stop = () => reader.abort();
  signal.throwIfAborted();
  signal.addEventListener("abort", stop, { once: true });
  const timer = setTimeout(stop, visual ? 12000 : 4500);
  const refs: Reference[] = [];
  try {
    const groups = [];
    for (let i = 0; i < chosen.length; i += 3)
      groups.push(thumbnails(chosen.slice(i, i + 3), reader.signal, visual));
    const queue = (await Promise.all(groups)).flat();
    const total = queue.length;
    let finished = 0;
    async function compareNext() {
      while (queue.length && !reader.signal.aborted) {
        const row = queue.shift()!;
        try {
          const response = await fetch(row.src, { signal: reader.signal, redirect: "error", credentials: "omit", referrerPolicy: "no-referrer" });
          if (!response.ok || Number(response.headers.get("content-length")) > maxBytes) continue;
          const blob = await response.blob();
          if (blob.size > maxBytes || reader.signal.aborted) continue;
          const sample = await readFrame(new File([blob], "art"));
          if (hasDetail(sample.grid)) refs.push({ ...row, grid: sample.grid });
        } catch { /* Skip unavailable thumbnails without losing the text result. */ }
        finally {
          if (!reader.signal.aborted) options?.progress(++finished, total);
        }
      }
    }
    await Promise.all([compareNext(), compareNext(), compareNext()]);
    signal.throwIfAborted();
    const count = new Set(refs.map(row => row.id)).size;
    const reference = hasDetail(grid) ? compareFrames(grid, refs) : null;
    return { reference, count };
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
  }
}
