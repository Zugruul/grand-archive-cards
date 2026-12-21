# grand-archive-cards

Normalized Grand Archive TCG card metadata (JSON and CSV) fetched from the official Grand Archive API (`https://api.gatcg.com`).

## Snapshot

- **Fetched at:** `2026-12-21T08:03:06.584Z`
- **API commit:** `0ce137942e1ca3486655473fed14ca8453594f28` (`production-live`)
- **Counts:** `2,814` cards (including flip back faces), `5,563` editions, `73` sets, `9` rarities
- **Files:**
  - `json/card.json`, `json/edition.json`, `json/set.json`, `json/rarity.json`, `json/options.json`
  - `csv/cards.csv`, `csv/editions.csv`, `csv/sets.csv`
  - `meta.json` (sha256 checksums and byte sizes)
  - `schemas/*.schema.json`

Card image files are **never** stored in this repository; `image_url` references official `https://api.gatcg.com/cards/images/...` URLs only.

## Rebuild & validate

```sh
npm install
npm run fetch
npm run validate
npm test
```

Requests are sent one at a time with a 300 ms minimum spacing, honest `User-Agent: ga-cli/0.1 (card-catalog-sync)`, persistent disk caching (`$GA_CACHE_DIR` or `~/.cache/ga-cli/http`), and immediate stop on HTTP `401` / `403`.

## Rights & attribution

Grand Archive TCG, card names, card text, set names, and artwork are copyright © Weebs of the Shore LLC. This repository is an unofficial fan/developer metadata snapshot and is not affiliated with or endorsed by Weebs of the Shore LLC.

No repository licence has been chosen yet. Keep this repository private until redistribution rights for card metadata and a code/schema licence are confirmed with Weebs of the Shore LLC.
