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

## Update the data

The workflow "Update card data" fetches the cards, checks them and commits the new files to `main`. Start it by hand in one of these ways:

- On GitHub, open the **Actions** tab, select **Update card data**, then select **Run workflow**.
- In a terminal, run `gh workflow run update-cards.yml`.

If there is no new card data, the run makes no commit. The run stops when the number of cards, editions or sets falls by more than 2%. To accept such a fall, set the input `allow_shrink`: `gh workflow run update-cards.yml -f allow_shrink=true`. An empty file always stops the run.

## Rebuild & validate

```sh
npm install
npm run fetch
npm run validate
npm test
```

Requests are sent one at a time with a 300 ms minimum spacing, honest `User-Agent: ga-cli/0.1 (card-catalog-sync)`, persistent disk caching (`$GA_CACHE_DIR` or `~/.cache/ga-cli/http`), and immediate stop on HTTP `401` / `403` and on a repeated `429`.

## Rights & attribution

The code, the schemas and the work of this repository are under the [MIT licence](LICENSE). You can use, change and share them, also in commercial work. In each copy or fork, keep the copyright line and the licence text, with the link to this repository (<https://github.com/Zugruul/grand-archive-cards>).

The software and the data come as they are, with no warranty. The author is not liable for their use.

The MIT licence does not cover the card names, card texts, set names and pictures. They are copyright © Weebs of the Shore LLC. There is no written permission from Weebs of the Shore LLC for their use here, and this repository cannot give you rights to them.

This repository is an unofficial fan/developer metadata snapshot. It is not affiliated with or endorsed by Weebs of the Shore LLC.
