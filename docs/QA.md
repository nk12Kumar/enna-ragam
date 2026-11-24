# QA pass — Enna Ragam? 0.1.0

Date: 24 November 2026 · Build: production bundle served by `server/index.mjs` (dark and light themes, 1440×900 and 390×844)
Method: exploratory pass with a console-error hook on every navigation (`error`, `unhandledrejection`, `console.error`), plus automated suites (`npm test`, `npm run test:api`, `tsc --noEmit`).

## What was exercised

| Area | Result |
| --- | --- |
| Home: counts, hero, recent strip, feature cards | Pass — 990 ragas · 72 melakarta · 37 talas · 2,404 songs |
| Hero search → results page | Pass — “Vatapi” returns the Dikshitar kriti with Hamsadhwani + Adi |
| Raga explorer: Popular / All / Melakarta 72 / Janya / Hindustani | Pass — counts 990 / 72 / 918 / 27 and 60 cards per page |
| Raga detail: scale, arohana, avarohana, parent melakarta, same scale, songs | Pass — Mohanam, Hamsadhwani, Kalyani all correct against source articles |
| Favourite a raga, then read it back in Library | Pass — “Saved” → Favourites 1 → Mohanam listed |
| Tala explorer: 37 cards, anga labels, metronome | Pass — Adi now first, play toggles to stop, no console errors |
| Tala detail: anga table, cycle diagram, chapu counts | Pass — Misra Chapu 3 + 4 |
| Song detail: facts, raga card, tala card | Pass — Vatapi Ganapatim, 8 facts |
| Listen sheet: intro, sample round-trip, unconfigured path | Pass — real AudD call returned a song; raga left blank with an explanation |
| Analyse page: mic denial | Pass after fix — now says how to allow the microphone |
| 404s: unknown raga id, unknown route | Pass |
| Mobile 390 px: all top-level pages | Pass after overflow fix — `scrollWidth − clientWidth = 0` |
| Light theme: home, raga detail, mobile | Pass after contrast fix |
| PWA: manifest linked, service worker controlling the page | Pass |

API suite (11 tests) and data-integrity suite (8 tests) pass; `tsc --noEmit` is clean.

## Issues found and fixed

1. **Horizontal overflow on the mobile home page (39 px).** Cause: the decorative `.orb-ticks` lines and the hero glow pseudo-element extended past the viewport. Fixed by shortening the ticks and confining the glow to the container. Verified `scrollWidth === clientWidth` at 390 px.
2. **Raga song counts showed “0 songs” in the Library.** Cause: the data builder wrote the un-counted raga array. Fixed by writing the counted set; Mohanam now reports 33.
3. **Light theme: orb label was dark-on-dark.** Fixed by pinning the orb's text colours (the orb stays dark in both themes).
4. **Light theme: muted labels and orange links under the contrast target.** Darkened `--muted`, `--faint`, `--accent-soft`; strengthened empty swara cells.
5. **Microphone denial produced a bare “Permission denied”.** Added `describeMicError()` with actionable copy for blocked, missing, and busy microphones.
6. **Talas were ordered by beat count** (Tisra Eka first). Now ordered by usage, so Adi leads.
7. **“Melakarta —” showed on janya ragas with no parent.** Replaced with the parent's mela number in the badge (“Janya · mela 65”) and a real value in the facts grid.

## Known limitations (by design, labelled in the UI)

- Raga and tala shown for a recognised song come only from the library; an unrecognised-but-identified song shows no raga at all.
- The audio analysis modules are heuristics: a 12–15 s clip with drone and percussion cannot separate similar scales reliably, and the UI says so.
- Some film-song rows lose their composer when the source table uses rowspans; the affected rows still carry the correct raga.

## Evidence

Screenshots in `docs/screenshots/` were captured during this pass (`home-dark`, `raga-hamsadhwani`, `tala-adi`, `listen-result`, `home-mobile`, `home-light-mobile`).
