# Scene roadmap

**29 December 2026** · [Thumbnail sizes release 61cbe0b](https://github.com/MagicLettuce42/scene/commit/61cbe0b5ab57d85e93a1c466950dd7dc0b26c5c1) · [Previous roadmap and release history](https://github.com/MagicLettuce42/scene/blob/af74883eab8fb056d178e2af248f13cc1865a591/ROADMAP.md)

## Recent releases

In **Search → Search by screenshot**, try **Saved** or **Popular**. If a download stops or times out, choose **Resume check** to retry only the missing images. If several titles use the matching image, choose an edition by year and format. **Check more stills** starts an optional second comparison after a miss.

| Order and version | Feature | Effort | What changed |
| --- | --- | --- | --- |
| 1 · 4ad47a98 | Consistent streaming availability | Small | Saved films use the same rules in Smart Collections, Watchlist and the planner. |
| 2 · 90900546 | Film progress and private bookmarks | Medium | Jump back in now includes paused films. |
| 3 · 5bdf24df | Find anything in Library | Medium | Imports can add hundreds of titles to browse. |
| 4 · f8eda4b7 | [Goals in Wrapped](https://github.com/MagicLettuce42/scene/pull/36) | Small | See progress against annual goals and carry selected targets forward. |
| 5 · b6ac97c1 | [Search by Screenshot](https://github.com/MagicLettuce42/scene/pull/38) | Small | Recognise narrow black side bars, reject weak colour matches and offer a second check. |
| 6 · 017adbb6 | [Resume check](https://github.com/MagicLettuce42/scene/pull/39) | Small | Finish a timed-out check without reloading completed images. |
| 7 · fdfe4417 | [Interrupted downloads](https://github.com/MagicLettuce42/scene/pull/40) | Small | Resume after a dropped connection or temporary server error. |
| 8 · 52e3e936 | [Slow Popular lookups](https://github.com/MagicLettuce42/scene/pull/41) | Small | Keep completed comparisons when loading Popular takes most of the available time. |
| 9 · dd329966 | [Shared images](https://github.com/MagicLettuce42/scene/pull/42) | Small | Choose between editions that share the matching still. |
| 10 · f6a78138 | [Different thumbnail sizes](https://github.com/MagicLettuce42/scene/pull/43) | Small | Offer every matching edition when the same file appears at different sizes. |

The remaining [Search by Screenshot checks](#search-by-screenshot) cover real devices and the accuracy of visual matches.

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

**Release f8eda4b7** · [Tests](tests/entertainment-goals.cjs) cover whole-series finishes, corrections across years and protection of existing targets. Desktop Chromium and mobile WebKit passed the copy and cancel flows with test accounts.

## Search by Screenshot

[Image search](https://github.com/MagicLettuce42/scene/pull/30) and [Saved and Popular comparisons](https://github.com/MagicLettuce42/scene/pull/31) shipped on mobile and desktop. Confirmed text searches the wider catalogue. Visual comparison checks up to nine supported titles at a time, with up to three images per title. Screenshots stay on the device.

### More reliable visual matches

**Release b6ac97c1** · The live mobile and desktop app passed the [stills checks](tests/screenshot-stills.cjs) in Chromium and mobile WebKit with fixture accounts and catalogue responses. This covered extra stills, a tie across checks, paging, failed downloads and retrying. No library writes occurred.

After a miss in **Saved** or **Popular**, choose **Check more stills** if extra images are available. This checks up to three more images per title from the same group. **More saved** and **More popular** move to the next group. Both actions leave the title field editable.

- [x] Compare six references against the original three without increasing the [per-action limits](lib/screenshot-compare.ts). Each check fetches up to 27 thumbnails with three simultaneous downloads. The optional second check reuses catalogue URLs and keeps the first comparisons, so overlapping editions can still produce **No clear match**.
- [x] Check the positions of light and dark areas before accepting a colour match. This rejected an incorrect match between two dark scenes when the right film was absent. Trim narrow black bars at the sides of a screenshot.
- [x] Compare different moments from two NASA TV launches and a gameplay clip. Both browsers matched 30 of 108 frames on the first check and 49 with extra stills. They missed 59, returned no wrong titles and declined all 108 trials with the right title absent.
- [x] Verify **Resume check** on mobile and desktop when a thumbnail takes longer than the deadline.
- [x] Verify [interrupted downloads](#interrupted-downloads) on mobile and desktop.
- [x] Verify [Resume check after a slow Popular lookup](#slow-popular-lookups) in mobile WebKit emulation and desktop Chromium.
- [x] Verify [titles that share an image](#titles-that-share-an-image) in Saved and Popular.
- [x] Verify [different sizes of the same image](#different-thumbnail-sizes) in mobile WebKit emulation and desktop Chromium.
- [ ] Review [interrupted gallery requests](#interrupted-gallery-requests-in-review) on mobile and desktop.
- [ ] Test on a physical iPhone. Measure time from tapping to results on mobile data and Wi-Fi. Check remakes with similar artwork and interrupted downloads. Keep screenshot processing on the device.

The [two-film test](tests/screenshot-open-films.cjs) still uses the same 24 test frames and seven unrelated titles. A second check recovered one shot from *Sintel* that was far from the original references. It was only half a second from one new reference. **Most different shots still go unidentified.**

| Browser and references per film | Nearby frames matched | Different shots matched | Misses | Wrong titles |
| --- | ---: | ---: | ---: | ---: |
| Chromium · 3 | 12/12 | 0/12 | 12 | 0 |
| Chromium · up to 6 | 12/12 | 1/12 | 11 | 0 |
| WebKit · 3 | 11/12 | 0/12 | 13 | 0 |
| WebKit · up to 6 | 11/12 | 1/12 | 12 | 0 |

Both browsers declined all 24 absent-title cases and 24 simulated ties. Across the other 95 detailed frames, matches rose from 9 to 44 with no wrong titles. That set includes consecutive frames and title cards. The test excluded 38 low-detail frames from that count.

The [capture checks](tests/screenshot-captures.cjs) use smaller JPEG references of the same images. Each browser improved from 21/28 to 28/28 with no wrong titles. The seven recovered images had black bars at the sides. Each browser also declined 28 absent-title cases and 28 ties.

| Browser | TV | Gameplay | Original and remake covers | Misses | Median / 95th percentile |
| --- | ---: | ---: | ---: | ---: | ---: |
| Desktop Chromium | 8/8 | 12/12 | 8/8 | 0 | 7 / 13 ms |
| Mobile WebKit simulation | 8/8 | 12/12 | 8/8 | 0 | 9 / 17 ms |

Timings cover local decoding and comparison with seven prepared thumbnails in one run. They exclude downloads, text recognition and UI time. In the separate Chromium artwork test, matches with side bars rose from 7/75 to 74/75. The previous four variations stayed at 297/300. No wrong titles were returned.

### Resume interrupted checks

**Release 017adbb6** · The production app passed in desktop Chromium and mobile WebKit with test accounts and simulated provider responses. Holding a competing still past the deadline on each pass triggered **Check paused**. Resuming requested one missing image, kept the typed title and left the tie unresolved. No library writes occurred.

On a slow connection, the first and ninth titles shared the same still. With a simulated 1.6 seconds per image, release `b6ac97c1` named the first title after checking only six. Scene now requests one image from every title before the second round. If the 12-second image check runs out of time, **Check paused** shows how many images remain. Choose **Resume check** to finish the same selection. Completed comparisons stay in memory until the check ends, the screenshot is replaced or the session changes.

In the same test both browsers paused after 18 of 27 images. Resuming took about 4.9 seconds and returned **No clear match**. With a 300 ms delay per image, the full first check took 3.3–3.4 seconds. These are single runs with controlled response delays and fixture accounts. Physical iPhone, Wi-Fi and mobile data measurements remain open.

### Interrupted downloads

Two simulated editions shared a still. In release `017adbb6`, losing the newer edition’s image before the timeout made the older edition look like a match. Both browsers reproduced it.

**Release fdfe4417** · Desktop Chromium and mobile WebKit emulation passed the [browser tests](tests/screenshot-stills.cjs) on the live app with simulated accounts, catalogue responses and network failures. After a disconnect or a temporary server error, **Resume check** requested only the missing image. Scene kept the typed title, returned **No clear match** when the stills tied and made no library writes.

If an image is gone, Scene offers title search. If the [catalogue response](tests/screenshot-frames.cjs) is incomplete, Scene keeps the same group and skips image downloads until you try again.

### Slow Popular lookups

In release `fdfe4417`, a simulated 9.2-second wait for **Popular** left less than 12 seconds for the images. When one download stalled, the overall 20-second timeout discarded 26 completed comparisons in both browsers.

**Release 52e3e936** · The image check gets up to 12 seconds within the same 20-second limit. On the live site, the [slow connection test](tests/screenshot-stills.cjs) delayed the list by 12 seconds and stalled one image. Desktop Chromium and mobile WebKit emulation kept 26 comparisons. **Resume check** fetched only the missing image and skipped both the list and gallery requests. The competing stills tied, so Scene showed **No clear match**.

### Titles that share an image

Two sample editions listed the same still first and sixth in their galleries. The first check picked the older edition in both browsers, even after resuming an interrupted download.

**Release dd329966** · Scene downloads each distinct image URL once per group and keeps every title that uses it. If a close match belongs to several titles and they all use the same image, Scene shows those titles with their format and year. Choose a title to inspect its catalogue entry. A weak match or a tie between different images still gives no recommendation.

On the live site, desktop Chromium and mobile WebKit emulation offered both editions in **Saved** and **Popular** using simulated accounts and catalogue results. The nine-title [release test](https://github.com/MagicLettuce42/scene/blob/0171c08d646801eb657d407ca929522ef5c6bba8/tests/screenshot-stills.cjs) requested 53 distinct images plus one retry across both checks. Switching editions required no new gallery request or library write.

### Different thumbnail sizes

**Release f6a78138** · In release `dd329966`, one edition appeared to win if the other listed the same file as a smaller poster. Scene now groups approved sizes by provider and case-sensitive filename. A still and a poster from different providers stay separate, even with the same filename.

On the live site, desktop Chromium and mobile WebKit emulation passed the Saved and Popular checks with simulated accounts and catalogue responses. In the [release test](https://github.com/MagicLettuce42/scene/blob/61cbe0b5ab57d85e93a1c466950dd7dc0b26c5c1/tests/screenshot-stills.cjs), a third title uses the shared image as its poster. All three appeared after resuming. The two checks requested 52 distinct images and one retry across nine titles. Neither browser wrote to the library.

### Interrupted gallery requests (in review)

Scene looks up galleries for up to nine titles in groups of three. If one request fails, the draft keeps the completed groups in memory. **Resume check** retries the missing groups. Scene waits for all the galleries before comparing images. Clearing the screenshot, closing the finder or switching accounts discards that progress.

In a test with nine titles, the same gallery request failed twice. Release `f6a78138` made nine requests in total. The draft made five in each browser. Both kept the typed title and offered all three editions after a separate image download failed and resumed. The [browser checks](tests/screenshot-stills.cjs) also cover a stalled gallery response, incomplete results and missing titles.

<details>
<summary>Reproduce the screenshot checks and see media credits</summary>

Run [the artwork checks](tests/screenshot-match.cjs) and [the variation checks](tests/screenshot-variations.cjs) with the same compiled CommonJS fixture directory as the browser suite. Include `lib/screenshot-compare.ts`, `app/api/search/frames/route.ts` and `app/api/search/popular/route.ts` in the compilation. When new posters or game art arrive, run `node scripts/index-screenshots.cjs <fixture-directory>` from the project root and recompile before testing. [Provider checks](tests/screenshot-frames.cjs) and [browser checks](tests/screenshot-search.cjs) use fixture accounts and provider responses. Run [the stills flow](tests/screenshot-stills.cjs) with `SCENE_TEST_WEBKIT=1` to include mobile WebKit. Set `SCENE_TEST_SLOW_STILLS=1` to hold a competing thumbnail past the real deadline during each pass. The test verifies that only the unfinished image is requested again.

To repeat the optional film test, download the [Big Buck Bunny trailer](https://download.blender.org/peach/trailer/trailer_400p.ogg) and [Sintel trailer](https://download.blender.org/durian/trailer/sintel_trailer-480p.mp4) into a local `frames` directory. Both are © Blender Foundation, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). These commands sample and resize the frames locally. Keep the media outside the repository and replace `$QA` with the compiled fixture directory.

```sh
mkdir -p frames/bunny frames/sintel
ffmpeg -i frames/trailer_400p.ogg -vf "fps=2,scale=384:-2" -start_number 0 -q:v 2 frames/bunny/%03d.jpg
ffmpeg -i frames/sintel_trailer-480p.mp4 -vf "fps=2,scale=384:-2" -start_number 0 -q:v 2 frames/sintel/%03d.jpg
SCENE_TEST_WEBKIT=1 node tests/screenshot-open-films.cjs "$QA" frames
```

The 108-frame check uses NASA TV’s [STS-114](https://commons.wikimedia.org/wiki/File:STS-114-launch-Jul26-2005.ogv) and [STS-115](https://commons.wikimedia.org/wiki/File:STS-115-Launch-September-9-2006.ogv) launches and [Anarch gameplay](https://commons.wikimedia.org/wiki/File:Anarch_-_Level_1_sample_gameplay.webm) captured by KittyTeggie. For each clip, take a reference every 15 seconds starting at 7.5 seconds. Compare screenshots 0.5, 3 and 6.5 seconds before and after each of the six references. Start with alternate references, then include the others after a miss. The TV clips went from 24/72 to 42/72 and gameplay from 6/36 to 7/36. All comparisons were local.

To run the [different-moment checks](tests/screenshot-moments.cjs), save the original NASA clips as `frames/sts114.video` and `frames/sts115.video`. Use the Wikimedia 480p VP9 transcode for `frames/anarch.video`. Keep all three files outside version control.

```sh
for clip in sts114 sts115 anarch
do
  mkdir -p "frames/$clip"
  ffmpeg -i "frames/$clip.video" -an -t 90 -vf "fps=2,scale=384:-2" -start_number 0 -q:v 2 "frames/$clip/%03d.jpg"
done
SCENE_TEST_WEBKIT=1 node tests/screenshot-moments.cjs "$QA" frames
```

For the capture checks, save the linked original images under the following paths. Run `SCENE_TEST_WEBKIT=1 node tests/screenshot-captures.cjs "$QA" frames`. The test resizes, pads, crops and recompresses them in memory. It also uses the two existing *Resident Evil 4* covers.

- `frames/tv/0.jpg` and `frames/tv/1.jpg` · NASA TV [STS-119](https://commons.wikimedia.org/wiki/File:STS-119-2009-03-18-S6-truss-segment-robotic-arm-handover.jpg) and [press conference](https://commons.wikimedia.org/wiki/File:Felisa_Wolfe-Simon.jpg), public domain.
- `frames/games/0.png` · [SuperTuxKart in-race](https://commons.wikimedia.org/wiki/File:SuperTuxKart_in-race_%282018%29.png), QwertyChouskie, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- `frames/games/1.jpg` · [0 A.D. Alpha 23](https://commons.wikimedia.org/wiki/File:0ad-alpha23.jpg), Wildfire Games, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
- `frames/games/2.jpg` · [SuperTuxKart 0.9](https://commons.wikimedia.org/wiki/File:Supertuxkart-0.9-screenshot-2.jpg), SuperTuxKart development team, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).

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

[More like this](https://github.com/MagicLettuce42/scene/pull/37) was closed without merging. The existing Games for you and Manga picks shelves stay in place.

[Tonight by time available](https://github.com/MagicLettuce42/scene/pull/34) was closed without merging. The existing Tonight picker and calendar planner stay in place.

[Scene Swipe](https://github.com/MagicLettuce42/scene/pull/18) and [Scene Match](https://github.com/MagicLettuce42/scene/pull/29) remain closed. [Movie Night](app/components/movie-night.tsx) and [Pick together](app/components/pick-together.tsx) remain available.

## How to ship each change

Preview the smallest useful change on mobile and desktop. Check narrow screens, keyboard navigation, reduced motion, missing artwork and slow connections. For library changes, test existing saves, account switching, offline retries and Undo. Run the [repository checks](README.md#checks) and relevant feature tests. Link the merged change here and record the live version after production verification.
