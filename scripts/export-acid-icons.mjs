// Run with Node and Inkscape after changing the wordmark or the S in public/favicon.svg.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const artwork = readFileSync(new URL("../public/favicon.svg", import.meta.url), "utf8");
for (const [size, maskable] of [[32], [180], [192], [512], [512, true]]) {
  // Keep the extremities of the slash within the central maskable circle.
  const input = maskable
    ? artwork.replace('id="monogram"', 'id="monogram" transform="translate(56 56) scale(.78125)"')
    : artwork;
  const filename = `scene-acid-${maskable ? "maskable-" : ""}${size}.png`;
  const output = fileURLToPath(new URL("../public/icons/" + filename, import.meta.url));
  execFileSync("inkscape", ["--pipe", "--export-filename=" + output, "--export-width=" + size], { input });
}

// Keep the public offline screen self-contained. No additional assets are cached.
const offline = new URL("../public/offline.html", import.meta.url);
const wordmark = readFileSync(new URL("../public/branding/scene-acid.svg", import.meta.url), "utf8");
const html = readFileSync(offline, "utf8");
const start = html.indexOf("<!-- wordmark -->");
const end = html.indexOf("<!-- /wordmark -->");
if (start < 0 || end < start) throw new Error("Missing offline wordmark markers");
writeFileSync(offline, html.slice(0, start) + "<!-- wordmark -->\n" + wordmark + html.slice(end));
