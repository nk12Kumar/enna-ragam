# Enna Ragam? — என்ன ராகம்?

**Hear the music. Discover the raga.**

Enna Ragam? listens to music playing nearby, identifies the song, and shows the Carnatic facts around it: raga, tala, composer, film, singer — with the source for each fact. It is a Progressive Web App with a self-hosted backend, built as a music-discovery product rather than a teaching site.

- **Listen** — a 12-second microphone clip goes to a recognition provider (AudD), then the recognised title is matched against a sourced library.
- **Search** — songs, composers, singers, films, ragas and talas, all from the same library.
- **Explore** — 990+ ragas (the 72 melakarta plus janya scales) and 37 talas with audible anga cycles.
- **Analyse** — experimental on-device pitch and onset analysis that *suggests* ragas and talas, always labelled as a prediction.

The hard rule of the product: **a raga or tala is shown only when a source records it.** Everything derived from audio is marked as a guess, with its confidence and caveats next to it.

---

## Screens

| Home | Raga | Tala |
| --- | --- | --- |
| ![Home](docs/screenshots/home-dark.png) | ![Raga](docs/screenshots/raga-hamsadhwani.png) | ![Tala](docs/screenshots/tala-adi.png) |

Recognition result, with the raga deliberately left blank because the library has no source for it:

![Listen result](docs/screenshots/listen-result.png)

<p align="left">
  <img src="docs/screenshots/home-mobile.png" width="240" alt="Mobile home, dark" />
  <img src="docs/screenshots/home-light-mobile.png" width="240" alt="Mobile home, light" />
</p>

The interface ships in a warm dark theme and a warm light theme, in a single 120 KB JS bundle plus self-hosted fonts.
A QA pass with screenshots and known limitations is in [`docs/QA.md`](docs/QA.md).

## Quick start (self-hosted)

```bash
git clone https://github.com/nk12Kumar/enna-ragam.git
cd enna-ragam
npm install
npm run data          # builds data/*.json from Wikipedia (cached in tools/cache)
npm run build
AUDD_TOKEN=your_key npm start   # http://localhost:5181
```

Without `AUDD_TOKEN` everything except live listening still works: search, both explorers, the library, and the sample recognition (which uses AudD's public test clip).

Development: `npm run dev` starts the API on 5181 and Vite on 5180 with a proxy.

### Environment

| Variable | Default | Meaning |
| --- | --- | --- |
| `AUDD_TOKEN` | — | AudD API token. 300 free requests, no card. Without it the recognise endpoint answers `503 PROVIDER_NOT_CONFIGURED`. |
| `PORT` | `5181` | HTTP port. |
| `HOST` | `127.0.0.1` | Bind address; use `0.0.0.0` in Docker. |
| `ENNA_DATA_DIR` | `./data` | Where the SQLite database lives. |

## Data and provenance

`tools/build-data.mjs` parses Wikipedia wikitext (bulk API, on-disk cache) and writes:

- `data/ragas.json` — 72 melakarta with their scales, ~900 janya ragas from the janya table, plus detail pages for the popular ragas (intro text, time of day, vadi/samvadi, thaat).
- `data/talas.json` — the 35 sapta-tala combinations derived arithmetically from angas (laghu = jati, drutam = 2, anudrutam = 1), plus Misra Chapu and Khanda Chapu.
- `data/songs.json` — composer composition lists (Tyagaraja, Dikshitar, Syama Sastri, Swathi Thirunal, Papanasam Sivan, Koteeswara Iyer, Gopalakrishna Bharati), the film-songs-by-raga table, and film tables on individual raga pages.

Song languages come from the source tables and are never inferred: Tamil (538), Telugu (368), Kannada (41), Malayalam (16), Sanskrit (33), plus the Hindi film catalogue (608) that the same by-raga table covers. A few rows name two languages (the Telugu/Tamil versions of one film). 980 rows have no language recorded in their source and stay blank rather than being guessed — Papanasam Sivan's 127 kritis are the biggest such group, because his list only names a language on a handful of rows. Search by language from the search page.

Every record keeps `source` (the article URL). No raga, tala or composer is inferred from a song's title.

Tests enforce this:

```bash
npm test           # theory + data integrity (72 melas, 7 notes each, no dangling ids…)
npm run test:api   # boots the real server on a temp database and exercises every endpoint
```

## Architecture

```
tools/            data pipeline (Wikipedia → JSON), icons, fonts
server/           Express 5 API + static host
  db.mjs          node:sqlite schema (no native deps)
  seed.mjs        JSON → SQLite, auto-runs on first boot
  recognition.mjs AudD adapter + library enrichment
src/              React 19 app
  lib/audio/      recorder, YIN pitch tracking, raga scoring, tala onset analysis, metronome
  lib/api.ts      one interface, two backends (server API or bundled static data)
  pages/          Home, Search, Ragas, RagaDetail, Talas, TalaDetail, SongDetail, Library, Analyse, Settings, About
tests/            node:test suites
```

Three modules stay separate on purpose:

1. **Song recognition** — provider only, returns title/artist.
2. **Raga knowledge** — sourced library lookups; blank when unknown.
3. **Audio analysis** — pitch histogram → tonic candidates → scale scoring; onset envelope → pulse and cycle → talas whose akshara count matches. Runs entirely in the browser.

### API

```
GET  /api/health                     counts + recognition status
GET  /api/stats                      library statistics and sources
GET  /api/ragas?q&tradition&category&scope=popular|all&limit&offset
GET  /api/ragas/:id                  scale, parent melakarta, neighbours, songs
GET  /api/analysis/ragas             compact pool for on-device analysis
GET  /api/talas                      all talas with song counts
GET  /api/talas/:id                  anga structure + songs
GET  /api/songs?q&raga&tala&kind&composer
GET  /api/songs/:id
GET  /api/search?q                   ragas, talas, songs, composers
POST /api/recognize                  audio body (audio/*) → provider result + enrichment
POST /api/recognize/sample           public test clip, no token needed
GET/POST/DELETE /api/history         device-scoped identification history
GET/POST/DELETE /api/favourites      device-scoped favourites
GET/POST /api/collections            named collections
```

Devices are identified by an `x-device-id` header generated in the browser and stored locally. There are no accounts, no analytics and no server-side profiles.

## Deployment

**Docker**

```bash
docker build -t enna-ragam .
docker run -p 5181:5181 -e AUDD_TOKEN=... -v enna-data:/app/data enna-ragam
```

**Any Node host** — `npm ci && npm run build && npm start` behind a reverse proxy. Microphone access requires HTTPS (or localhost); the service worker and the manifest need the same origin.

**Static edition (GitHub Pages)** — `npm run build:static` produces `dist-static/`: the full app with bundled library data and localStorage for history/favourites. Search, both explorers and the analysis pages work; live recognition reports that it needs the self-hosted API.

**Windows desktop (portable, no install)**

```bash
npm run desktop:build     # -> release/Enna-Ragam-0.1.0-portable.exe
```

Double-click the exe. It starts a private API on `127.0.0.1` inside the app, keeps the library and your history in `enna-ragam-data` beside the exe (so it runs from a USB stick), and takes the recognition key in **Settings → Recognition provider** — no environment variables, no terminal. `npm run desktop` runs the same shell against the source tree; `npm run desktop:smoke` boots it headlessly and prints the API health as JSON.

**Install as a PWA** — installs from Chrome/Edge on desktop, and on iPhone/iPad via Share → Add to Home Screen.

## Roadmap

- Hindustani depth: thaat mapping, time-of-day practice, khayal and thumri forms.
- Named collections, so a teacher can keep a syllabus of ragas and kritis.
- Offline recognition via published fingerprint embeddings (removing the provider dependency).
- Raga-specific phrase detection — the thing that actually separates similar scales.

## Credits and licences

- Code: MIT (see `LICENSE`).
- Music data: compiled from Wikipedia, CC BY-SA 4.0 — each record links to its article.
- Fonts: Fraunces, Inter, Noto Sans Tamil (SIL Open Font License), self-hosted in `public/fonts`.
- Recognition: [AudD](https://audd.io) when configured.

Built by [Neeraj Kumar N](https://github.com/nk12Kumar).
