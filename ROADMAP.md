# Scene roadmap

**Reviewed 21 December 2026** against [main at e17e9ea](https://github.com/MagicLettuce42/scene/commit/e17e9ea2323a286d762ba1401538999899a020f5).

Help people find something they’ll enjoy tonight, return to a story without losing their place and rediscover forgotten favourites across film, TV, games and manga.

**All four planned stages and [Search by Screenshot](#search-by-screenshot) are live.** The next focus is recognising scenes without readable titles. [Scene Match](#shelved--scene-match) and [Scene Swipe](#shelved--scene-swipe) are on hold.

## What we can build on

| Area | Already in Scene |
| --- | --- |
| Look and feel | [Cinema sign-in](app/components/sign-in-art.tsx), [title artwork and fallbacks](app/components/title-hero.tsx), [save feedback](app/components/scene-motion.tsx), a compact [mobile footer](https://github.com/MagicLettuce42/scene/pull/10) and automatic [wide artwork on Home](https://github.com/MagicLettuce42/scene/pull/11). |
| Discovery | [For You](app/api/for-you/route.ts) uses likes and ratings to explain recommendations. [Tonight](lib/tonight.ts) supplies moods and time limits. [Pick together](app/components/pick-together.tsx) finds choices from two watchlists. |
| Library | [One shelf](lib/scene-shelf.ts) brings all four formats together. Members can make [manual collections](app/components/library-collections.tsx), save [filter presets](lib/filter-presets.ts) and plan [individual episodes](app/components/episode-planner.tsx). |
| Progress | [TV episodes](app/components/episode-tracker.tsx), [game statuses](lib/gaming-state.ts), [guide trophies and achievements](app/components/game-guide.tsx) and [manga chapters and volumes](lib/manga-state.ts) already have tracking. [Monthly and yearly recaps](app/components/wrapped.tsx) use recorded activity. |

## 1. Finish the visual redesign

- [x] **Sign-up and password reset.** [Registration and recovery now match the cinema sign-in screen](https://github.com/MagicLettuce42/scene/pull/16).
- [x] **Title details.** [Updated artwork, information and actions across films, TV, games and manga](https://github.com/MagicLettuce42/scene/pull/17).
- [x] **Mobile navigation and motion.** [Tab highlight, icon lift and page entrance](https://github.com/MagicLettuce42/scene/pull/19) are live in release `78c3e78e`. Reduce Motion keeps navigation immediate.
- [x] **Game artwork.** [Wide features, 5:4 game cards and cover fallbacks](https://github.com/MagicLettuce42/scene/pull/20) are live on mobile and desktop in release `624ea54e`.
- [x] **Empty and loading states.** [Illustrated Library, Search and Calendar screens, retry actions and the loading wordmark](https://github.com/MagicLettuce42/scene/pull/21) are live on mobile and desktop in release `db2a39dc`.

**Motion direction.** Use a brief wordmark entrance on sign-in, a soft reveal for backdrops and a small confirmation when saving. Extend [the CSS transitions](app/globals.css) and [GSAP feedback](app/components/scene-motion.tsx). Test a short Blender animation of the [electric yellow wordmark](public/branding/scene-acid.svg) for a one-off welcome. Keep the static logo available, honour reduced motion and let people use the page immediately. Skip repeat splash screens.

**Ready when** a new member can register, recover access and save a title at phone and desktop sizes, including with missing artwork or motion disabled. Extend [cinema layout checks](tests/cinema-polish.cjs) and [sign-up checks](tests/signup.cjs).

## 2. Rediscover the library

- [x] **Smart Collections.** [Private, automatically updating collections](https://github.com/MagicLettuce42/scene/pull/22) are live on mobile and desktop in release `4c368cf2`. Save filters and see why each title matches. Manual collections remain separate.
- [x] **Watchlist Rescue.** [Library → Saved](https://github.com/MagicLettuce42/scene/pull/23) is live on mobile and desktop in release `9f7e2dd7`. Revisit titles saved at least 90 days ago or browse undated saves separately. Plan a date, snooze for 30 days or remove a title from Saved. Each action supports Undo.

**Ready when** marking a film watched removes it from both suggestions without changing a manual collection. Check that another device reflects the change, Undo restores the original save date and a streaming availability check never changes it.

## 3. Pick up where you left off

- [x] **Where Was I?** [Private notes](https://github.com/MagicLettuce42/scene/pull/24) are live on mobile and desktop in release `2c062085`. Save an episode, game checkpoint or manga chapter note in Library or title details. Spoiler-free mode hides notes and checkpoint names until revealed.
- [x] **Gaming Progress.** [Playtime, completion and platform tracking](https://github.com/MagicLettuce42/scene/pull/25) are live on mobile and desktop in release `49e2cff3`. Open a saved game in Library or My games to update progress and check PS5 trophies or Xbox achievements where a guide is available.
- [x] **Entertainment Goals.** [Annual targets](https://github.com/MagicLettuce42/scene/pull/26) are live on mobile and desktop in release `7409ad5e`. Set individual targets for films, series, games and manga in Library → In progress. Plan next year separately. Counts use the last 3,000 changes in [private activity history](lib/activity-history.ts). Whole-series Watched marks count from this release onwards. Clearing activity resets counts and keeps targets.

**Ready when** a member can resume on a second device with the correct private note and progress. Repeated sync must count each completion only once.

## 4. Welcome returning and new members

- [x] **Weekly Digest.** [Your weekly summary](https://github.com/MagicLettuce42/scene/pull/27) is live on mobile and desktop in release `b75a464c`. Opt in from Updates → Weekly digest or Account → Notifications. [Your week in Scene](app/components/digest-view.tsx) combines seven days of private activity with upcoming episodes, chapters, releases and recent updates. Skip empty weeks, group duplicate notices and leave reminders and unread counts alone. In-app only.
- [x] **Import Library.** [Letterboxd and IMDb imports](https://github.com/MagicLettuce42/scene/pull/28) are live on mobile and desktop in release `c124f16f`. Open Account → Import library to [review a CSV](app/components/import-panel.tsx) in groups of 25. Choose Watchlist or Watched, check remakes and skip duplicates. Existing notes and progress are preserved. Ratings, reviews and dates stay in the export.

**Ready when** a repeated import creates no duplicates and past watches stay out of this week’s activity. A member can turn off the digest without losing release reminders.

## Search by Screenshot

**[Released on mobile and desktop](https://github.com/MagicLettuce42/scene/pull/30) in `52421f2b`.** Open Search → Search by screenshot. Scene compares the image with built-in artwork on the device, then suggests a title from visible English text or a compatible installed model. Check or edit the suggestion before searching. Only confirmed search text and public catalogue identifiers leave the device for lookup.

- [x] Compare 125 images covering all 75 built-in titles, plus compact colour grids for the original three sample stills. Look up films, TV and games through Scene’s configured catalogue providers. Check artwork and stills for up to three leading provider candidates. Keep text results available when reference images cannot load.
- [x] Respect Gaming preferences, distinguish a visual match from a text result and preserve remake and game edition choices. Clear the screenshot on dismissal or sign-out.
- [x] Run the [artwork variation check](tests/screenshot-variations.cjs) in Chromium. The 75 built-in titles produced 75 correct resized matches, 75 correct zoomed matches, 73 correct matches with subtitles and 74 with black bars. There were three misses and no wrong titles. These are variations on known artwork.
- [ ] Test unfamiliar scenes without readable titles. Start with rights-cleared frames that differ from each title’s cover, including similar-looking remakes and titles outside the catalogue. Report wrong answers and misses separately, including on a phone without an installed vision model.

### Repeating the checks

Run [the artwork checks](tests/screenshot-match.cjs) and [the variation checks](tests/screenshot-variations.cjs) with the same compiled CommonJS fixture directory as the browser suite. Include `lib/screenshot-match.ts` in the compilation. When new posters or game art arrive, run `node scripts/index-screenshots.cjs <fixture-directory>` from the project root and recompile before testing. [Provider checks](tests/screenshot-frames.cjs) and [browser checks](tests/screenshot-search.cjs) use fixture accounts and provider responses.

Preview frame sources include [Dune via T3](https://www.t3.com/active/outdoors/did-the-water-from-air-clothes-of-dune-just-become-a-reality), [Severance via Architectural Digest](https://www.admagazine.com/articulos/severance-convierte-una-oficina-en-un-cuarto-de-miedo-con-su-diseno-de-set) and [Cyberpunk 2077 via NoobFeed](https://www.noobfeed.com/articles/geforce-rtx-5080-performance-cyberpunk-2077-path-tracing-dlss-4-tested).

## Shelved · Scene Match

[Draft #29](https://github.com/MagicLettuce42/scene/pull/29) was closed without merging. The [preview branch](https://github.com/MagicLettuce42/scene/tree/feature/scene-match) keeps the four-title knockout for reference. [Movie Night voting](app/components/movie-night.tsx) stays unchanged.

## Shelved · Scene Swipe

The [sample recommendation deck](https://github.com/MagicLettuce42/scene/pull/18) is closed without merging. The preview branch retains the touch and keyboard prototype for reference. No release or library integration is planned.

## Keeping this current

Effort estimates are relative. Check an item when it merges, link the change and record any remaining rollout step. For library changes, verify older saves, private account boundaries and recovery after a failed sync. For visual changes, check narrow phones, desktop, keyboard controls and reduced motion.
