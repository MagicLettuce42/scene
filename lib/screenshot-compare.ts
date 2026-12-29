import { sceneFetch } from "./auth/client";
import { artwork, stillId, type Item } from "./screenshot-catalogue";
import { compareFrames, readFrame, type Reference } from "./screenshot-match";

export const batchSize = 9;
const allowed = /^https:\/\/(?:image\.tmdb\.org\/t\/p\/w(?:185|300)|images\.igdb\.com\/igdb\/image\/upload\/t_(?:cover_big|screenshot_med))\/[A-Za-z0-9_-]{1,110}\.jpg$/;
const maxBytes = 750_000;

type Thumbnail = { id: string; src: string };
export type StillsReview = {
  refs: Reference[];
  remaining: Thumbnail[];
  // A pause resumes the same pass. A normal review starts the optional extra pass.
  pause?: { pending: Thumbnail[]; extra: boolean; base: number };
};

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
    const stills = Array.isArray(extra) ? extra : [];
    // Count unique, approved thumbnails. Explicit name searches keep their
    // existing cover, backdrop and up to four stills.
    const images = visual ? [backdrop, ...stills, poster] : [poster, backdrop, ...stills.slice(0, 4)];
    const unique = new Set(images.filter((src): src is string => typeof src === "string" && allowed.test(src)));
    return [...unique].slice(0, 6).map((src, i) => ({ id: item.id, src, position: i }));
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
  options?: { mode: "stills"; review?: StillsReview; progress: (finished: number, total: number) => void }) {
  const visual = options?.mode === "stills";
  const chosen = items.filter(stillId)
    .slice(0, visual ? batchSize : 3);
  const reader = new AbortController();
  const stop = () => reader.abort();
  signal.throwIfAborted();
  signal.addEventListener("abort", stop, { once: true });
  const timer = setTimeout(stop, visual ? 12000 : 4500);
  const review = options?.review;
  const pause = review?.pause;
  const extra = pause?.extra ?? !!review;
  const base = pause?.base ?? review?.refs.length ?? 0;
  // Keep the first set in contention. A close runner-up from either pass
  // must still prevent an ambiguous identification.
  const refs: Reference[] = review ? [...review.refs] : [];
  try {
    const queue: Thumbnail[] = [], remaining: Thumbnail[] = [];
    if (review) {
      // Reuse the validated URLs from this group's existing metadata requests.
      remaining.push(...review.remaining);
      for (const row of pause?.pending ?? review.remaining) {
        if (allowed.test(row.src) && chosen.some(item => item.id === row.id)) queue.push(row);
      }
    } else {
      const groups = [];
      for (let i = 0; i < chosen.length; i += 3)
        groups.push(thumbnails(chosen.slice(i, i + 3), reader.signal, visual));
      const rows = (await Promise.all(groups)).flat();
      signal.throwIfAborted();
      // If the metadata itself timed out we cannot know the full group.
      if (visual && reader.signal.aborted)
        return { reference: null, count: 0, added: 0, more: undefined, extra, timedOut: true };
      // Give every title one turn before starting its second or third image.
      if (visual) rows.sort((a, b) => a.position - b.position);
      for (const { id, src, position } of rows) {
        (visual && position >= 3 ? remaining : queue).push({ id, src });
      }
    }
    // Includes in-flight requests, which are no longer in the work queue.
    const pending = new Set(queue);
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
          if (!reader.signal.aborted && hasDetail(sample.grid)) refs.push({ ...row, grid: sample.grid });
        } catch { /* Skip unavailable thumbnails without losing the text result. */ }
        finally {
          if (!reader.signal.aborted) {
            pending.delete(row);
            options?.progress(++finished, total);
          }
        }
      }
    }
    await Promise.all([compareNext(), compareNext(), compareNext()]);
    signal.throwIfAborted();
    const count = new Set(refs.map(row => row.id)).size;
    const added = refs.length - base;
    // A still that has not arrived yet could tie the current best result.
    if (visual && pending.size) {
      const more: StillsReview = { refs, remaining, pause: { pending: [...pending], extra, base } };
      return { reference: null, count, more, added, extra, timedOut: true };
    }
    const reference = hasDetail(grid) ? compareFrames(grid, refs) : null;
    const more: StillsReview | undefined = !extra && !reference && count && remaining.length ? { remaining, refs } : undefined;
    return { reference, count, more, added, extra, timedOut: false };
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
  }
}
