# Scene roadmap

**29 December 2026** · [Wrapped release 9f301e2](https://github.com/MagicLettuce42/scene/commit/9f301e2df3697862fa43ccbea9586de11eab9c2f) · [Previous roadmap and release history](https://github.com/MagicLettuce42/scene/blob/af74883eab8fb056d178e2af248f13cc1865a591/ROADMAP.md)

## Your year in Scene

In **Library → Wrapped → Year**, review your goals alongside your activity. Choose which targets to keep for the following year. Existing targets are protected and progress stays with the year you earned it.

| Order | Proposed work | Effort | Why now |
| --- | --- | --- | --- |
| 1 · 4ad47a98 | Consistent streaming availability | Small | Saved films use the same rules in Smart Collections, Watchlist and the planner. |
| 2 · 90900546 | Film progress and private bookmarks | Medium | Jump back in now includes paused films. |
| 3 · 5bdf24df | Find anything in Library | Medium | Imports can add hundreds of titles to browse. |
| 4 · f8eda4b7 | Goals in Wrapped | Small | Finished series and individual episodes now have separate totals. |
| Trial · 5 | Personal game and manga picks | Large | Extend the recommendation explanations Scene already gives films and TV. |

The next trial is opt-in. [Screenshot recognition](#search-by-screenshot) has a separate test plan.

## Released

### 1. Make “On my services” mean the same thing everywhere

The original test used a saved 90-minute film with a 25-hour-old Netflix listing. [Smart Collections](lib/smart-collections.ts) still matched it, [Watchlist](lib/watchlist-availability.ts) returned “Check availability” and the [evening planner](lib/evening-plans.ts) excluded it.

- [x] Apply one rule for region, selected services, provider corrections and the existing 24-hour freshness window. Count subscription and free offers only.
- [x] Keep the title saved when a listing expires. Show **Check availability** with a retry action and explain why the title dropped out of a filtered list.

**Release 4ad47a98** — [Consistency checks](tests/service-consistency.cjs) cover UK and US listings, the 24-hour boundary, missing checks, rentals, corrections and upcoming releases. The [browser tests](tests/smart-collections.cjs) simulate an outage and retry. The save date and [Rescue](lib/watchlist-rescue.ts) snooze survive the refresh.

### 2. Pick up a film where you stopped

[Film progress](app/components/film-progress.tsx) brings the continuity of [Where Was I?](lib/progress-notes.ts) to films on Home and in Library.

- [x] Add **Save my place** to film details. Enter hours and minutes, optionally add a private note, then edit or clear the bookmark. The member sets the position manually. Scene makes no assumption about playback in another app.
- [x] Show the film in [Library → In progress](app/components/library-progress.tsx) and Jump back in. Keep the bookmark when runtime is unknown and omit the time remaining. Keep paused films out of Rescue and support them in Smart Collections.

**Release 90900546** · [Film progress tests](tests/film-progress.cjs) and [sync recovery](tests/undo-sync.cjs) passed. Desktop Chromium saved 1h 08m into a 100-minute film. Mobile WebKit showed 32 minutes remaining and an edit returned to desktop with 28 minutes left. This used simulated sign-in and storage. Physical device checks remain open.

### 3. Search the whole library in one place

[Library search](app/components/library-search.tsx) runs on the device. [Search tests](tests/library-search.cjs) cover selecting a remake by year, opening details, returning to the same filters and scroll position, and reviewing an import with unmatched rows. The search index stays in memory and excludes notes and reviews.

- [x] Bring the search already used in the [calendar picker](app/components/scene-hub.tsx) and [collection editor](app/components/library-collections.tsx) to Library itself. Search [all four formats](lib/scene-shelf.ts) across Saved, In progress and Finished. Show status, year or edition to distinguish similar titles.
- [x] Add **View imported titles** after [CSV review](app/components/import-panel.tsx). Show what was added and offer a way back to unresolved matches without retaining the CSV.

**Release 5bdf24df** · Desktop Chromium and mobile WebKit checked 26 sample rows in two batches. Both returned to the same filtered results after opening a remake. [Import tests](tests/library-import.cjs) cover duplicate prevention and preserving progress.

### 4. Put annual goals beside the year in review

- [x] Add an optional goals section to [Wrapped](app/components/wrapped.tsx). Show finished series separately from watched episodes. Use the same [counting rules](lib/entertainment-goals.ts) as Library and offer to copy selected targets into the next year.
- [x] Explain what the [last 3,000 activity changes](lib/activity-history.ts) cover. Flag incomplete periods when known. Respect paused or cleared history and keep imported watches out of this week’s activity.

**[Release checks](tests/entertainment-goals.cjs)** — A whole-series finish counts once in Goals, Wrapped and the [Weekly Digest](lib/weekly-digest.ts) for the relevant periods. A January correction reverses a December finish. Copying goals preserves existing next-year targets.

## Next trial

### 5. Give game and manga picks a reason

In **Appearance & home**, turn on **More like this** and show **Games for you** or **Manga picks** in Home sections. Put a shelf in the first two positions to see it straight away. The [setting](app/components/home-settings.tsx) starts off and preserves the current order.

- [x] [Match games](lib/similar-picks.ts) by a shared genre and platform. Respect the member’s platform selection, Gaming switch, existing games and known edition names. Use the local catalogue and saved game details.
- [x] Check [manga categories](lib/manga-source.ts). In four 12-title public batches sorted by user count at offsets 0, 12, 60 and 240, 47 of 48 records had at least two recognised genres. This sample only covers popular titles. Require two shared genres with a completed work. Use ordinary recommendations when there is no evidence, including older saves without categories. Never send the reading list to Kitsu.
- [x] [Test](tests/similar-picks.cjs) adding to Play later or Want to read, dismissing a suggestion, undo, refreshing, and switching off personalisation. Dismissals affect recommendations only. The latest 500 are kept per account.
- [ ] Try the opt-in shelf on a physical phone and a desktop. Check whether the reason makes sense without opening details, especially for alternative editions and older manga saves.

## Search by Screenshot

[Image search](https://github.com/MagicLettuce42/scene/pull/30) and [Saved and Popular comparisons](https://github.com/MagicLettuce42/scene/pull/31) shipped on mobile and desktop. Confirmed text searches the wider catalogue. Visual comparison checks up to nine supported titles at a time, with up to three images per title. Screenshots stay on the device.

The [two-film test](tests/screenshot-open-films.cjs) used three reference stills per film and seven unrelated titles. A nearby frame often worked. A different shot from the same film failed every time.

| Browser | Nearby frames matched | Different shots matched | Misses | Wrong titles |
| --- | ---: | ---: | ---: | ---: |
| Chromium | 12/12 | 0/12 | 12 | 0 |
| WebKit | 11/12 | 0/12 | 13 | 0 |

- [ ] Repeat on a physical iPhone and desktop with rights-cleared TV scenes, gameplay, genuine remake pairs and titles missing from the candidate list. Record wrong answers, misses and time to result separately.
- [ ] Compare a larger set of reference stills against the same test cases. Expand only if more distinct shots match without increasing wrong answers or exceeding the current [request limits](lib/screenshot-compare.ts). Keep **No clear match** and editable title search. Cloud image processing remains outside this plan.

<details>
<summary>Reproduce the screenshot checks and see media credits</summary>

Both browsers declined all 24 absent-title cases and all 24 simulated ties. The separate Chromium artwork check covered 75 titles under four transformations. It returned 297 correct matches, three misses and no wrong titles.

Run [the artwork checks](tests/screenshot-match.cjs) and [the variation checks](tests/screenshot-variations.cjs) with the same compiled CommonJS fixture directory as the browser suite. Include `lib/screenshot-compare.ts`, `app/api/search/frames/route.ts` and `app/api/search/popular/route.ts` in the compilation. When new posters or game art arrive, run `node scripts/index-screenshots.cjs <fixture-directory>` from the project root and recompile before testing. [Provider checks](tests/screenshot-frames.cjs) and [browser checks](tests/screenshot-search.cjs) use fixture accounts and provider responses. Run [the stills flow](tests/screenshot-stills.cjs) with `SCENE_TEST_WEBKIT=1` to include mobile WebKit.

To repeat the optional film test, download the [Big Buck Bunny trailer](https://download.blender.org/peach/trailer/trailer_400p.ogg) and [Sintel trailer](https://download.blender.org/durian/trailer/sintel_trailer-480p.mp4) into a local `frames` directory. Both are © Blender Foundation, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). These commands sample and resize the frames locally. Keep the media outside the repository and replace `$QA` with the compiled fixture directory.

```sh
mkdir -p frames/bunny frames/sintel
ffmpeg -i frames/trailer_400p.ogg -vf "fps=2,scale=384:-2" -start_number 0 -q:v 2 frames/bunny/%03d.jpg
ffmpeg -i frames/sintel_trailer-480p.mp4 -vf "fps=2,scale=384:-2" -start_number 0 -q:v 2 frames/sintel/%03d.jpg
SCENE_TEST_WEBKIT=1 node tests/screenshot-open-films.cjs "$QA" frames
```

Preview frame sources include [Dune via T3](https://www.t3.com/active/outdoors/did-the-water-from-air-clothes-of-dune-just-become-a-reality), [Severance via Architectural Digest](https://www.admagazine.com/articulos/severance-convierte-una-oficina-en-un-cuarto-de-miedo-con-su-diseno-de-set) and [Cyberpunk 2077 via NoobFeed](https://www.noobfeed.com/articles/geforce-rtx-5080-performance-cyberpunk-2077-path-tracing-dlss-4-tested).

</details>

## What’s already shipped

The four stages of the previous roadmap are complete. [Search by Screenshot](#search-by-screenshot) followed in releases `52421f2b` and `68d32207`.

| Area | Shipped |
| --- | --- |
| Design | [Animated sign-in](https://github.com/MagicLettuce42/scene/pull/12), [touch-friendly logo](https://github.com/MagicLettuce42/scene/pull/14), [opening screen and nine themes](https://github.com/MagicLettuce42/scene/pull/15), [registration and recovery](https://github.com/MagicLettuce42/scene/pull/16), [title details](https://github.com/MagicLettuce42/scene/pull/17), [mobile navigation](https://github.com/MagicLettuce42/scene/pull/19), [game artwork](https://github.com/MagicLettuce42/scene/pull/20) and [empty and loading states](https://github.com/MagicLettuce42/scene/pull/21). |
| Library | [Smart Collections](https://github.com/MagicLettuce42/scene/pull/22) and [Watchlist Rescue](https://github.com/MagicLettuce42/scene/pull/23). |
| Progress | [Where Was I?](https://github.com/MagicLettuce42/scene/pull/24), [Gaming Progress](https://github.com/MagicLettuce42/scene/pull/25) and [Entertainment Goals](https://github.com/MagicLettuce42/scene/pull/26). |
| Returning and new members | [Weekly Digest](https://github.com/MagicLettuce42/scene/pull/27) and [Letterboxd and IMDb imports](https://github.com/MagicLettuce42/scene/pull/28). |

### Shelved

[Tonight by time available](https://github.com/MagicLettuce42/scene/pull/34) was closed without merging. The existing Tonight picker and calendar planner stay in place.

[Scene Swipe](https://github.com/MagicLettuce42/scene/pull/18) and [Scene Match](https://github.com/MagicLettuce42/scene/pull/29) remain closed. [Movie Night](app/components/movie-night.tsx) and [Pick together](app/components/pick-together.tsx) remain available.

## How to ship each change

Preview the smallest useful change on mobile and desktop. Check narrow screens, keyboard navigation, reduced motion, missing artwork and slow connections. For library changes, test existing saves, account switching, offline retries and Undo. Run the [repository checks](README.md#checks) and relevant feature tests. Link the merged change here and record the live version after production verification.
