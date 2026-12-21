# Scene roadmap

**Reviewed 21 December 2026** against [main at 9ace978](https://github.com/MagicLettuce42/scene/commit/9ace9788533bc58773aca89776a76dd10859aad3).

Help people find something they’ll enjoy tonight, return to a story without losing their place and rediscover forgotten favourites across film, TV, games and manga.

**Current focus** is [Scene Match](#5-choose-a-title-together). Try the three choices on one screen and check the winner in your personal calendar. [Scene Swipe](#shelved--scene-swipe) is on hold.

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
- [x] **Import Library.** [CSV imports](https://github.com/MagicLettuce42/scene/pull/28) are live on mobile and desktop in release `c124f16f`. In Account → Import library, [review a CSV](app/components/import-panel.tsx) from Letterboxd or IMDb in groups of 25. Choose Watchlist or Watched, check remakes and skip duplicates. Keep existing notes and progress. Ratings, reviews and dates stay in the export. Consider more formats after testing these two.

**Ready when** a repeated import creates no duplicates and past watches stay out of this week’s activity. A member can turn off the digest without losing release reminders.

## 5. Choose a title together

- [ ] **Scene Match · In review.** In Watchlist → Shared, open a list and choose Vote & choose. [Start a knockout](app/components/scene-match.tsx) with four films or series. Pick two finalists and a winner on one device. Try Undo and Rematch, open the winning title or choose a free evening in your personal calendar.

**Ready when** the result leaves [Movie Night votes](app/components/movie-night.tsx) untouched. Removing a contender must stop an active match. Planning the winner must protect existing bookings, including a change made on another device.

## Ideas to test later

| Idea | Effort | First experiment |
| --- | --- | --- |
| Search by Screenshot | Large | Try a private, opt-in lookup for film, TV and game screenshots. Show possible matches and an uncertain result. Decide how to process and delete images before accepting uploads. |

## Shelved · Scene Swipe

The [sample recommendation deck](https://github.com/MagicLettuce42/scene/pull/18) is closed without merging. The preview branch retains the touch and keyboard prototype for reference. No release or library integration is planned.

## Keeping this current

Effort estimates are relative. Check an item when it merges, link the change and record any remaining rollout step. For library changes, verify older saves, private account boundaries and recovery after a failed sync. For visual changes, check narrow phones, desktop, keyboard controls and reduced motion.
