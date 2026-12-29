import { sceneFetch } from "./auth/client";
import { artwork, stillId, type Item } from "./screenshot-catalogue";
import { identifyFrame, readFrame, type Reference } from "./screenshot-match";

export const batchSize = 9;
const allowed = /^https:\/\/(?:image\.tmdb\.org\/t\/p\/w(?:185|300)|images\.igdb\.com\/igdb\/image\/upload\/t_(?:cover_big|screenshot_med))\/[A-Za-z0-9_-]{1,110}\.jpg$/;
const maxBytes = 750_000;

type Thumbnail = { ids: string[]; src: string };
type GalleryBatch = NonNullable<Awaited<ReturnType<typeof thumbnails>>>;
export type StillsReview = {
  // Only complete batches from this selection can survive a catalogue retry.
  galleries: { ready: Map<string, GalleryBatch>; checked: number };
  pause?: never;
} | {
  galleries?: never;
  refs: Reference[];
  remaining: Thumbnail[];
  // A pause resumes the same pass. A normal review starts the optional extra pass.
  pause?: { pending: Thumbnail[]; extra: boolean; base: number };
};

// Never send image data or descriptors. Each authenticated request uses at
// most three public IDs. A failed lookup must not silently remove a rival.
async function thumbnails(items: Item[], signal: AbortSignal, visual: boolean) {
  const params = new URLSearchParams();
  items.forEach(item => params.append("id", stillId(item)!));
  const response = await sceneFetch("/api/search/frames?" + params, { signal })
    .then(async r => r.ok ? (await r.json() as { frames?: Record<string, unknown>; incomplete?: boolean }) : null)
    .catch(() => null);
  const result = response?.frames;
  if (response?.incomplete || !result || typeof result !== "object" || Array.isArray(result)) return null;
  if (visual && items.some(item => !Array.isArray(result[stillId(item)!]))) return null;
  return items.flatMap(item => {
    const poster = artwork(item)?.replace("/t/p/w500/", "/t/p/w185/");
    const backdrop = "kind" in item && item.backdrop?.replace("/t/p/w780/", "/t/p/w300/");
    const extra = result[stillId(item)!];
    const stills = Array.isArray(extra) ? extra : [];
    // Count unique, approved thumbnails. Explicit name searches keep their
    // existing cover, backdrop and up to four stills.
    const images = visual ? [backdrop, ...stills, poster] : [poster, backdrop, ...stills.slice(0, 4)];
    const unique = new Map<string, string>();
    for (const src of images) {
      if (typeof src !== "string" || !allowed.test(src)) continue;
      // Both providers put the size just before the filename. Keep the
      // provider and case-sensitive file ID, and fetch the first approved URL.
      const key = src.replace(/\/[^/]+(\/[^/]+)$/, "$1");
      if (!unique.has(key)) unique.set(key, src);
      if (unique.size === 8) break; // Six stills, a backdrop and a poster.
    }
    return [...unique].map(([key, src], position) => ({ id: item.id, key, src, position }));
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

// Only interrupted transfers belong in the resume queue. Retrying a
// missing, oversized or undecodable image cannot complete this comparison.
async function loadThumbnail(src: string, signal: AbortSignal) {
  let blob: Blob;
  try {
    const response = await fetch(src, { signal, redirect: "error", credentials: "omit", referrerPolicy: "no-referrer" });
    const status = response.status;
    if (status === 408 || status === 429 || status >= 500) return "retry";
    if (!response.ok || Number(response.headers.get("content-length")) > maxBytes) return "unavailable";
    blob = await response.blob();
  } catch { return "retry"; }
  if (signal.aborted) return "retry";
  if (blob.size > maxBytes) return "unavailable";
  try {
    return (await readFrame(new File([blob], "art"))).grid;
  } catch { return "unavailable"; }
}

export async function compareResults(grid: Uint8Array, items: Item[], signal: AbortSignal,
  options?: { mode: "stills"; deadline: number; review?: StillsReview; progress: (finished: number, total: number) => void }) {
  const visual = options?.mode === "stills";
  const chosen = items.filter(stillId)
    .slice(0, visual ? batchSize : 3);
  const reader = new AbortController();
  const stop = () => reader.abort();
  signal.throwIfAborted();
  signal.addEventListener("abort", stop, { once: true });
  const budget = options ? Math.min(12000, options.deadline - performance.now()) : 4500;
  // Reading a response body or decoding a blob may outlast a cancelled fetch.
  // Stop waiting at the deadline. Late samples cannot change the saved pass.
  const stopped = new Promise<null>(resolve =>
    reader.signal.addEventListener("abort", () => resolve(null), { once: true }));
  const timer = setTimeout(stop, Math.max(0, budget));
  const galleries = options?.review?.galleries;
  const review = options?.review && "refs" in options.review ? options.review : undefined;
  const pause = review?.pause;
  const extra = pause?.extra ?? !!review;
  const base = pause?.base ?? review?.refs.length ?? 0;
  const incomplete = (issue: "timeout" | "catalogue" | "unavailable", more?: StillsReview) =>
    ({ reference: null, shared: undefined, count: 0, added: 0, more, extra, issue });
  // Keep the first set in contention. A close runner-up from either pass
  // must still prevent an ambiguous identification.
  const refs: Reference[] = review ? [...review.refs] : [];
  try {
    if (budget <= 0) return incomplete("timeout", options?.review);
    const queue: Thumbnail[] = [], remaining: Thumbnail[] = [];
    if (review) {
      // Reuse the validated URLs from this group's existing metadata requests.
      remaining.push(...review.remaining);
      for (const row of pause?.pending ?? review.remaining) {
        if (allowed.test(row.src) && row.ids.every(id => chosen.some(item => item.id === id))) queue.push(row);
      }
    } else {
      const groups = [];
      for (let i = 0; i < chosen.length; i += 3) {
        const items = chosen.slice(i, i + 3);
        const key = JSON.stringify(items.map(item => [item.id, stillId(item)]));
        groups.push({ key, items });
      }
      const ready = new Map<string, GalleryBatch>();
      const requests = groups.map(async ({ key, items }) => {
        const batch = galleries?.ready.get(key) ?? await thumbnails(items, reader.signal, visual);
        // A response that finishes after the deadline must not change a paused check.
        if (batch && !reader.signal.aborted) ready.set(key, batch);
      });
      await Promise.race([Promise.all(requests), stopped]);
      signal.throwIfAborted();
      // Do not download or rank anything while another title could tie.
      const missing = groups.filter(group => !ready.has(group.key));
      if (missing.length) {
        const checked = chosen.length - missing.reduce((n, group) => n + group.items.length, 0);
        return incomplete(reader.signal.aborted ? "timeout" : "catalogue",
          visual && checked ? { galleries: { ready, checked } } : undefined);
      }
      // Preserve catalogue order even if the last response was a retry.
      const rows = groups.flatMap(group => ready.get(group.key)!);
      // Give every title one turn before starting its second or third image.
      if (visual) rows.sort((a, b) => a.position - b.position);
      // A remake can list the same still in a later position. Record every
      // owner before downloading it once, in the earliest applicable pass.
      const images = new Map<string, Thumbnail>();
      for (const { id, key, src, position } of rows) {
        const existing = images.get(key);
        if (existing) existing.ids.push(id);
        else if (position < 6) {
          const image = { ids: [id], src };
          images.set(key, image);
          (visual && position >= 3 ? remaining : queue).push(image);
        }
      }
    }
    // Includes in-flight requests, which are no longer in the work queue.
    const pending = new Set(queue);
    const total = queue.length;
    let unavailable = false;
    async function compareNext() {
      while (queue.length && !reader.signal.aborted) {
        const row = queue.shift()!;
        const sample = await loadThumbnail(row.src, reader.signal);
        if (reader.signal.aborted || sample === "retry") continue;
        pending.delete(row);
        if (sample === "unavailable") unavailable = true;
        else if (hasDetail(sample)) {
          for (const id of row.ids) refs.push({ id, src: row.src, grid: sample });
        }
        options?.progress(total - pending.size, total);
      }
    }
    await Promise.race([Promise.all([compareNext(), compareNext(), compareNext()]), stopped]);
    signal.throwIfAborted();
    if (unavailable || (!visual && pending.size)) return incomplete("unavailable");
    const count = new Set(refs.map(row => row.id)).size;
    const added = refs.length - base;
    // A still that has not arrived yet could tie the current best result.
    if (visual && pending.size) {
      const more: StillsReview = { refs, remaining, pause: { pending: [...pending], extra, base } };
      return { reference: null, shared: undefined, count, more, added, extra, issue: reader.signal.aborted ? "timeout" : "interrupted" };
    }
    const result = hasDetail(grid) ? identifyFrame(grid, refs) : null;
    const reference = result?.level === "shared" ? null : result;
    const shared = result?.level === "shared" ? result.ids : undefined;
    const more: StillsReview | undefined = !extra && !reference && count && remaining.length ? { remaining, refs } : undefined;
    return { reference, shared, count, more, added, extra, issue: undefined };
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
  }
}
