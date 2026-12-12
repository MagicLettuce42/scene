// Use the browser and compiled fixture directory from mobile-flows.cjs.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { fixture, origin } from "./mobile-flows.cjs";

const require = createRequire(import.meta.url);
const compiled = (file) => require(path.resolve(process.argv[2], file));
const { chromium } = require(process.env.SCENE_PLAYWRIGHT_PATH || "playwright");
const { services } = compiled("lib/catalogue.js");
const { ServiceMark } = compiled("app/components/catalogue-cards.js");
const { default: WatchOptions } = compiled("app/components/watch-options.js");
const picker = services
  .map(({ key }) => renderToStaticMarkup(createElement(ServiceMark, { serviceKey: key })))
  .join("");
const options = (...providers) =>
  renderToStaticMarkup(
    createElement(WatchOptions, {
      title: { id: "tmdb-movie-1", kind: "movie", tmdbId: 1, name: "Sample" },
      offers: providers.map(({ key, name }) => ({
        key,
        name,
        type: "sub",
        linkKind: "guide",
        url: "https://www.justwatch.com/uk/",
      })),
      selected: providers.map(({ key }) => key),
    }),
  );
const disney = services.find((s) => s.key === "disney");
const prime = services.find((s) => s.key === "prime");
const rows = services.map((s) => options(s)).join("") + options(disney, prime) + options(prime, disney);
const browser = await chromium.launch({
  executablePath: process.env.SCENE_CHROMIUM || "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox"],
});
try {
  const { page } = await fixture(browser, true);
  await page.goto(origin);
  await page.getByRole("button", { name: "Your Scene account and settings" }).waitFor();
  // Render the actual shared components with the app stylesheet, independent of today's listings.
  await page.evaluate(
    async (markup) => {
      const samples = document.createElement("div");
      samples.className = "daylight-shell";
      samples.innerHTML = markup;
      document.body.append(samples);
      samples.querySelector("dialog").showModal();
      await document.fonts.ready;
    },
    `<dialog id="mark-test" class="modal title-modal"><div class="modal-inner">
        ${rows}<div class="service-options">${picker}</div>
        <div class="account-detail"><div class="service-options">${picker}</div></div>
      </div></dialog>`,
  );
  const badges = page.locator("#mark-test .service-mark");
  assert.equal(await badges.count(), services.length * 3 + 4);
  for (const width of [320, 370, 375, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    const failures = await badges.evaluateAll((marks) => {
      const errors = [];
      for (const badge of marks) {
        const box = badge.getBoundingClientRect();
        const text = badge.querySelector("text");
        const range = document.createRange();
        range.selectNodeContents(badge);
        const ink = (text || range).getBoundingClientRect();
        if (
          !ink.width ||
          ink.left < box.left + 1 ||
          ink.right > box.right - 1 ||
          ink.top < box.top ||
          ink.bottom > box.bottom
        ) {
          errors.push(badge.textContent + " clipped at " + box.width + "px");
        }
        const next = badge.nextElementSibling;
        if (
          badge.parentElement.matches(".film-service-marks") &&
          next &&
          next.getBoundingClientRect().left < box.right
        ) {
          errors.push(badge.textContent + " overlaps " + next.textContent);
        }
      }
      return errors;
    });
    assert.deepEqual(failures, [], "Badge layout at " + width + "px: " + failures.join(", "));
  }
  console.log("PASS service badges in both pickers, individual and shared watch guides at six widths");
} finally {
  await browser.close();
}
