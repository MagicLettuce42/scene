# Scene roadmap

**Reviewed 19 December 2026** against [main at 047012d](https://github.com/MagicLettuce42/scene/commit/047012d7d273e2b8c2457aba361b9a38345c33e0). The baseline below reflects merged code. Deployment status is unverified.

Help people find something they’ll enjoy tonight, return to a story without losing their place and rediscover forgotten favourites across film, TV, games and manga.

**The first design task** is to try [Scene Swipe](#2-scene-swipe) on a phone and a desktop with sample titles. Test the gestures and buttons before connecting anyone’s library.

**The first release** should finish the electric yellow account screens and title details. Swipe can reuse the finished details view.

## What we can build on

| Area | Already in Scene |
| --- | --- |
| Look and feel | [Cinema sign-in](app/components/sign-in-art.tsx), [title artwork and fallbacks](app/components/title-hero.tsx), [save feedback](app/components/scene-motion.tsx), a compact [mobile footer](https://github.com/MagicLettuce42/scene/pull/10) and automatic [wide artwork on Home](https://github.com/MagicLettuce42/scene/pull/11). |
| Discovery | [For You](app/api/for-you/route.ts) uses likes and ratings to explain recommendations. [Tonight](lib/tonight.ts) supplies moods and time limits. [Pick together](app/components/pick-together.tsx) finds choices from two watchlists. |
| Library | [One shelf](lib/scene-shelf.ts) brings all four formats together. Members can make [manual collections](app/components/library-collections.tsx), save [filter presets](lib/filter-presets.ts) and plan [individual episodes](app/components/episode-planner.tsx). |
| Progress | [TV episodes](app/components/episode-tracker.tsx), [game statuses](lib/gaming-state.ts), [guide trophies and achievements](app/components/game-guide.tsx) and [manga chapters and volumes](lib/manga-state.ts) already have tracking. [Monthly and yearly recaps](app/components/wrapped.tsx) use recorded activity. |

## 1. Finish the visual redesign

- [ ] **Sign-up and password reset.** Carry the sign-in artwork, wordmark and form styling through [registration](app/components/scene-access.tsx), verification, [recovery](app/reset-password/page.tsx) and success. Check expired links, validation and the phone keyboard.
- [ ] **Title details.** Give the backdrop more room. Keep the title, runtime, availability and primary action legible together. Prioritise Save and Where to watch for films, and Resume or Track for series. Use the same hierarchy for Play later and Want to read on game and manga details. Keep spoiler controls and the poster fallback.
- [ ] **Mobile navigation and motion.** Give the selected icon a short lift. Keep labels, tap targets, focus and scroll position steady when switching sections. Check rapid taps and Back.
- [ ] **Game artwork.** Audit [GameArtwork](app/components/game-artwork.tsx) across Search, Home and Library. Keep covers edge to edge, protect off-centre lettering and show the game name when art fails.
- [ ] **Empty and loading states.** Pair a Scene illustration with one useful action in an empty library, search or calendar. Distinguish no matches from a service error. Reserve space for art while it loads and reveal it once ready.

**Motion direction.** Use a brief wordmark entrance on sign-in, a soft reveal for backdrops and a small confirmation when saving. Extend [the CSS transitions](app/globals.css) and [GSAP feedback](app/components/scene-motion.tsx). Test a short Blender animation of the [electric yellow wordmark](public/branding/scene-acid.svg) for a one-off welcome. Keep the static logo available, honour reduced motion and let people use the page immediately. Skip repeat splash screens.

**Ready when** a new member can register, recover access and save a title at phone and desktop sizes, including with missing artwork or motion disabled. Extend [cinema layout checks](tests/cinema-polish.cjs) and [sign-up checks](tests/signup.cjs).

## 2. Scene Swipe

**Estimated effort · Medium**

Start with films and TV, where [personal recommendations](lib/personal-recommendations.ts) already work. Show one full-screen backdrop, a short reason for the pick, runtime and a matching service. Use electric yellow to confirm a choice.

| Intent | Phone | Desktop and keyboard | Result |
| --- | --- | --- | --- |
| Save | Swipe right | Save · Right arrow | Add to the watchlist once and advance. |
| Dismiss | Swipe left | Dismiss · Left arrow | Skip for this session. Keep permanent Hide separate. |
| More information | Swipe up | Details · Up arrow | Open title details. Closing returns to the same card. |
| Already watched | Tap Watched | Watched button | Use the existing watched action. Preserve episode checkmarks. |
| Undo | Tap Undo | Undo button | Restore the last card and reverse its change if still current. |

- [ ] **Preview.** Offer every action as a visible button on both layouts. Try a short drag that cancels, an accidental save, missing art, an empty deck and reduced motion. Keep arrow shortcuts inactive in filters and dialogs.
- [ ] **Connect discovery.** Filter by mood, genre, runtime and selected services in the member’s region. Offer a starter set for new members. Let people relax filters explicitly when no picks remain.
- [ ] **Learn from choices.** Use likes and strong ratings for similar picks. Remove saved, watched and dismissed cards from the current deck. Try using saves as a lighter preference signal. Keep skips temporary.
- [ ] **Verify sync.** Test fast swipes, failed saves, account switching and Undo after a change on another device. Extend [recommendation refresh](tests/for-you-refresh.cjs) and [undo checks](tests/undo-sync.cjs).

**Ready when** someone can find a film on a chosen service, inspect it, save it, undo and recover the same card using touch or keyboard.

## 3. Rediscover the library

- [ ] **Smart Collections · Medium.** Turn filters into named, automatically updating shelves. Try “Unwatched films up to 90 minutes on my services”. Save the rules, keep manual collections intact and show why each title qualifies. Add format-specific rules such as Playing and Reading.
- [ ] **Watchlist Rescue · Small once dates exist.** Record when a title is saved. [Library entries](lib/library-state.ts) currently lack a reliable save date. Offer undated entries separately and never infer age from an availability check. Try a 90-day threshold for unwatched titles. Offer Plan, Snooze and Remove with Undo.

**Ready when** marking a film watched removes it from both suggestions without changing a manual collection. A second device should show the same result.

## 4. Pick up where you left off

- [ ] **Where Was I? · Medium.** Extend private title notes to a specific episode, game checkpoint or manga chapter. Show the right note on return, respect spoiler settings and keep notes out of shared lists.
- [ ] **Gaming Progress · Medium.** Add hours played, percentage complete and the platform used per game. Surface existing guide achievements where available. Keep the current Play later, Playing and Finished statuses usable on their own.
- [ ] **Entertainment Goals · Medium.** Set optional yearly targets for films watched, series finished, games completed and manga chapters read. [Activity history](lib/activity-history.ts) counts episodes, so record series completions separately. Respect paused or cleared history and reverse counts on Undo.

**Ready when** a member can resume on a second device with the correct private note and progress. Repeated sync must count each completion only once.

## 5. Welcome returning and new members

- [ ] **Weekly Digest · Medium.** Combine [updates](lib/updates.ts), upcoming episodes, releases and personal activity in an opt-in weekly view. Start in the app. Skip empty weeks, deduplicate alerts and offer a clear off switch.
- [ ] **Import Library · Large.** Start with Letterboxd and IMDb exports, then add other documented formats. The [existing importer](lib/use-library-sync.ts) handles older Scene data. Preview matches, flag remakes and duplicates, let members resolve conflicts and preserve existing notes and progress.

**Ready when** a repeated import creates no duplicates and past watches stay out of this week’s activity. A member can turn off the digest without losing release reminders.

## Ideas to test later

| Idea | Effort | First experiment |
| --- | --- | --- |
| Scene Match | Medium | Run a four-title knockout from a shared shortlist. Hand the winner to the evening planner and compare the experience with [Movie Night voting](app/components/movie-night.tsx). |
| Search by Screenshot | Large | Try a private, opt-in lookup for film, TV and game screenshots. Show possible matches and an uncertain result. Decide how to process and delete images before accepting uploads. |

## Keeping this current

Effort estimates are relative. Check an item when it merges, link the change and record any remaining rollout step. For library changes, verify older saves, private account boundaries and recovery after a failed sync. For visual changes, check narrow phones, desktop, keyboard controls and reduced motion.
