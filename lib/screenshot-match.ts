// Compare a frame with the artwork index on the device. These are
// distances between colour grids, not probabilities of a title being correct.
export type Reference = { id: string; src: string; grid: Uint8Array };
export type FrameResult = { id: string; src: string; level: "close" | "possible" } | null;
const cols = 20, rows = 12;
const maxBytes = 10 * 1024 * 1024;

export function frameType(bytes: Uint8Array) {
  const starts = (...values: number[]) => values.every((n, i) => bytes[i] === n);
  if (starts(0x89, 80, 78, 71, 13, 10, 26, 10)) return "image/png";
  if (starts(255, 216, 255)) return "image/jpeg";
  if (starts(82, 73, 70, 70) && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return "image/webp";
  return null;
}


// Compare at a few centre crops, using bilinear interpolation of the existing
// reference. Never increase the size of the downloaded index.
function gridDistance(grid: Uint8Array, ref: Uint8Array, trim: number) {
  let sum = 0;
  const scale = 1 - trim * 2;
  for (let y = 0; y < rows; y++) {
    const py = y * scale + trim * (rows - 1);
    const y0 = Math.floor(py), fy = py - y0;
    for (let x = 0; x < cols; x++) {
      const px = x * scale + trim * (cols - 1);
      const x0 = Math.floor(px), fx = px - x0;
      const off = (y0 * cols + x0) * 3;
      for (let c = 0; c < 3; c++) {
        const a = off + c, b = a + cols * 3;
        const value = (ref[a] * (1 - fx) + ref[a + 3] * fx) * (1 - fy)
          + (ref[b] * (1 - fx) + ref[b + 3] * fx) * fy;
        sum += (grid[(y * cols + x) * 3 + c] - value) ** 2;
      }
    }
  }
  return Math.sqrt(sum / grid.length);
}


export function compareFrames(grid: Uint8Array, references: Reference[]): FrameResult {
  if (grid.length !== rows * cols * 3) return null;
  // Several editions have both landscape and portrait art. They should never
  // compete against themselves when measuring the gap to the runner-up.
  const distinct = new Map<string, { id: string; src: string; distance: number }>();
  for (const ref of references) {
    if (ref.grid.length !== grid.length) continue;
    let sum = 0;
    for (let i = 0; i < grid.length; i++) sum += (grid[i] - ref.grid[i]) ** 2;
    let distance = Math.sqrt(sum / grid.length);
    if (distance >= 10 && distance < 75) {
      for (const trim of [.036, .059, .09, .128]) {
        distance = Math.min(distance, Math.max(10, gridDistance(grid, ref.grid, trim)));
      }
    }
    if (distance < (distinct.get(ref.id)?.distance ?? Infinity))
      distinct.set(ref.id, { id: ref.id, src: ref.src, distance });
  }
  const [best, next] = Array.from(distinct.values()).sort((a, b) => a.distance - b.distance);
  if (!best || best.distance > 24 || (next && next.distance - best.distance < 10)) return null;
  return { id: best.id, src: best.src, level: best.distance < 10 ? "close" : "possible" };
}

export async function artworkIndex() {
  const { default: data } = await import("./screenshot-index.json");
  const { default: stills } = await import("./screenshot-stills.json");
  return [...data, ...stills].map(row => ({ ...row, grid: Uint8Array.from(atob(row.grid), c => c.charCodeAt(0)) }));
}

function canvas(width: number, height: number) {
  const element = document.createElement("canvas");
  element.width = width;
  element.height = height;
  const ctx = element.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw Error("This browser can’t compare images.");
  return ctx;
}

function sampleGrid(source: HTMLCanvasElement) {
  const w = cols * 6, h = rows * 6;
  const ctx = canvas(w, h);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, w, h).data;
  // Ignore thin, near-black bars from widescreen playback.
  function black(y: number) {
    for (let x = 0; x < w; x++) {
      const index = (y * w + x) * 4;
      if (pixels[index] + pixels[index + 1] + pixels[index + 2] > 44) return false;
    }
    return true;
  }
  let trim = 0;
  while (trim < h / 6 && black(trim) && black(h - 1 - trim)) trim++;
  const grid = new Uint8Array(cols * rows * 3);
  for (let y = 0; y < rows; y++) {
    const start = trim + Math.round(y * (h - 2 * trim) / rows);
    const end = trim + Math.round((y + 1) * (h - 2 * trim) / rows);
    for (let x = 0; x < cols; x++) {
      for (let channel = 0; channel < 3; channel++) {
        let sum = 0;
        for (let i = start; i < end; i++)
          for (let j = x * 6; j < (x + 1) * 6; j++) sum += pixels[(i * w + j) * 4 + channel];
        grid[(y * cols + x) * 3 + channel] = Math.round(sum / (6 * (end - start)));
      }
    }
  }
  return grid;
}

// Only draw a bounded copy. Strip metadata and release any local URL before
// returning. Neither the original file nor the grid goes to a network API.
export async function readFrame(source: File | string) {
  let url: string;
  if (typeof source === "string") {
    url = source;
  } else {
    if (!source.size || source.size > maxBytes) throw Error("Choose a non-empty image up to 10 MB.");
    const type = frameType(new Uint8Array(await source.slice(0, 12).arrayBuffer()));
    if (!type) throw Error("Choose a JPEG, PNG or WebP screenshot.");
    url = URL.createObjectURL(source.slice(0, source.size, type));
  }
  try {
    const image = new Image();
    image.src = url;
    await image.decode().catch(() => { throw Error("Couldn’t read this image. Try another screenshot."); });
    const w = image.naturalWidth, h = image.naturalHeight;
    if (w * h > 25000000 || Math.min(w,h) < 40) throw Error("Choose a screenshot between 40 pixels per side and 25 megapixels.");
    const scale = Math.min(1, 1400 / Math.max(w, h));
    const ctx = canvas(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.drawImage(image,
      0, 0, ctx.canvas.width, ctx.canvas.height);
    return { grid: sampleGrid(ctx.canvas), src: ctx.canvas.toDataURL("image/jpeg", .92) };
  } finally {
    if (typeof source !== "string") URL.revokeObjectURL(url);
  }
}
