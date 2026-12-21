# Scene roadmap

**21 December 2026** · [Repository reviewed at af74883](https://github.com/MagicLettuce42/scene/commit/af74883eab8fb056d178e2af248f13cc1865a591) · [Previous roadmap and release history](https://github.com/MagicLettuce42/scene/blob/af74883eab8fb056d178e2af248f13cc1865a591/ROADMAP.md)

## “I have 35 minutes. What can I finish?”

The next release should make that question easy to answer from your library. Open **Tonight** on your phone and see the film you bookmarked on your laptop, with 32 minutes left and a current streaming option. Beside it, see the next 24-minute episode of a series you follow. Prefer to play or read? Set aside half an hour in **Calendar**.

Start by making streaming listings consistent. Then bring film progress to **Jump back in**. Together, those changes give Tonight the information it needs.

| Order | Proposed work | Effort | Why now |
| --- | --- | --- | --- |
| 1 · 4ad47a98 | Consistent streaming availability | Small | Saved films use the same rules in Smart Collections, Watchlist and the planner. |
| Now · 2 | Film progress and private bookmarks | Medium | Film is the missing format in Jump back in. |
| Next · 3 | Tonight, by time available | Medium | Use the first two changes to suggest something that fits. |
| Next · 4 | Find anything in Library | Medium | Imports can add hundreds of titles to browse. |
| Next · 5 | Goals in Wrapped | Small | People can set annual goals but have to leave the recap to see how they did. |
| Explore · 6 | Personal game and manga picks | Large | Extend the recommendation explanations Scene already gives films and TV. |

The order and effort estimates are proposals. Library search and Wrapped can ship independently. [Screenshot recognition](#search-by-screenshot) has a separate test plan.

## Now

### 1. Make “On my services” mean the same thing everywhere

The original test used a saved 90-minute film with a 25-hour-old Netflix listing. [Smart Collections](lib/smart-collections.ts) still matched it, [Watchlist](lib/watchlist-availability.ts) returned “Check availability” and the [evening planner](lib/evening-plans.ts) excluded it.

- [x] Apply one rule for region, selected services, provider corrections and the existing 24-hour freshness window. Count subscription and free offers only.
- [x] Keep the title saved when a listing expires. Show **Check availability** with a retry action and explain why the title dropped out of a filtered list.

**Release 4ad47a98** — [Consistency checks](tests/service-consistency.cjs) cover UK and US listings, the 24-hour boundary, missing checks, rentals, corrections and upcoming releases. The [browser tests](tests/smart-collections.cjs) simulate an outage and retry. The save date and [Rescue](lib/watchlist-rescue.ts) snooze survive the refresh.

### 2. Pick up a film where you stopped

[Home](app/components/scene-home.tsx) offers **Mark watched** for a film. [Where Was I?](lib/progress-notes.ts) already covers episodes, game checkpoints and chapters. Give films the same continuity.

- [ ] Add **Save my place** to film details. Enter hours and minutes, optionally add a private note, then edit or clear the bookmark. The member sets the position manually. Scene makes no assumption about playback in another app.
- [ ] Show the film in [Library → In progress](app/components/library-progress.tsx) and Jump back in. Keep the bookmark when runtime is unknown and omit the time remaining. Keep paused films out of Rescue and support them in Smart Collections.

**Release check** — Save 1h 08m into a 100-minute film on desktop. The phone shows 32 minutes left. Spoiler-free mode conceals the note. Marking watched counts once towards goals, and Undo restores the bookmark. Check [sync recovery](tests/undo-sync.cjs) and keep notes out of shared lists.

## Next

### 3. Let Tonight work with the time you have

- [ ] Connect [Tonight’s time choices](lib/tonight.ts) to the [calendar planner](app/components/evening-planner.tsx). Offer up to three choices from the library first. Explain each one with remaining minutes, a released episode number or a confirmed service.
- [ ] Offer a timed session for a game in Playing or a manga in Reading. Let the member choose the length. Scheduling a session never records playtime or marks a chapter complete.

**Release check** — In the [planner tests](tests/evening-plans.cjs), offer the paused film and a 24-minute episode as separate options for a 35-minute window. Exclude a 40-minute episode, future episodes and unknown runtimes from guaranteed fits. Respect Gaming off, hidden formats and existing plans. Leave the calendar unchanged until the member confirms.

### 4. Search the whole library in one place

- [ ] Bring the search already used in the [calendar picker](app/components/scene-hub.tsx) and [collection editor](app/components/library-collections.tsx) to Library itself. Search [all four formats](lib/scene-shelf.ts) across Saved, In progress and Finished. Show status, year or edition to distinguish similar titles.
- [ ] Add **View imported titles** after [CSV review](app/components/import-panel.tsx). Show what was added and offer a way back to unresolved matches without retaining the CSV.

**Release check** — After a [multi-page import](tests/library-import.cjs), pick the right remake by year, open its details and return to the same filters and scroll position. Reimporting adds no duplicates. Library queries stay on the device.

### 5. Put annual goals beside the year in review

- [ ] Add an optional goals section to [Wrapped](app/components/wrapped.tsx). Show finished series separately from watched episodes. Use the same [counting rules](lib/entertainment-goals.ts) as Library and offer to copy selected targets into the next year.
- [ ] Explain what the [last 3,000 activity changes](lib/activity-history.ts) cover. Flag incomplete periods when known. Respect paused or cleared history and keep imported watches out of this week’s activity.

**Release check** — A whole-series finish counts once in Goals, Wrapped and the [Weekly Digest](lib/weekly-digest.ts) for the relevant periods. A January correction reverses a December finish. Copying goals preserves existing next-year targets.

## Explore

### 6. Give game and manga picks a reason

[For You](lib/personal-recommendations.ts) can explain a suggestion using a film or series someone liked. The [game and manga shelves](app/components/media-shelves.tsx) use platforms and catalogue selections. Start with a small optional **More like this** shelf after a member finishes a game or manga.

- [ ] Trial games first using genre and platform. Explain the connection in one line and let members dismiss the suggestion. Exclude editions already in My games and respect Gaming off.
- [ ] Check whether reliable manga categories are available before extending the trial. The [current manga record](lib/manga-state.ts) has no genre field. Keep general discovery available when there’s too little evidence.

**Trial check** — With Gaming off, no game suggestion appears. A dismissed title stays hidden after refresh. Testers can explain each suggested connection. Keep the shelf optional in [Home settings](app/components/home-settings.tsx).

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

[Scene Swipe](https://github.com/MagicLettuce42/scene/pull/18) and [Scene Match](https://github.com/MagicLettuce42/scene/pull/29) remain closed. [Movie Night](app/components/movie-night.tsx) and [Pick together](app/components/pick-together.tsx) remain available.

## How to ship each change

Preview the smallest useful change on mobile and desktop. Check narrow screens, keyboard navigation, reduced motion, missing artwork and slow connections. For library changes, test existing saves, account switching, offline retries and Undo. Run the [repository checks](README.md#checks) and relevant feature tests. Link the merged change here and record the live version after production verification.
