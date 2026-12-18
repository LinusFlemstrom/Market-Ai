# Setup

Installation and start commands are in [START-HERE.md](../START-HERE.md). Use a short folder path on Windows.

## Test data or real data

`.env` in the project root decides:

- `APP_ENV=fixtures`: made-up test data, no keys needed. Every page shows a warning.
- `APP_ENV=development`: real services. Copy `.env.example` to `.env` and fill in the keys you have. A service
  without a key is shown as "Not connected", and nothing is made up in its place.

| Service | Gives | Keys |
| --- | --- | --- |
| Anthropic | Recognises the item in a photo | `VISION_API_KEY` |
| Tradera | Items for sale and completed sales | `TRADERA_APP_ID`, `TRADERA_APP_KEY` |
| eBay | Items for sale | `EBAY_CLIENT_ID`, `EBAY_CLIENT_SECRET` |

Never commit or send `.env`.

## Database

With an empty `DATABASE_URL`, the server uses a SQLite file in `backend/data/`. For PostgreSQL, run
`docker compose up -d db` and use the address shown in `.env.example`.

### Marketplace cache

The API creates `marketplace_cache` in the same database at startup. By default, active listings and
marketplace image search results are reused for one hour. Completed sales are reused for four hours.
To change the durations, set these values in the root `.env` and restart the API.

| Setting | Default in seconds | Effect of zero |
| --- | ---: | --- |
| `MARKETPLACE_CACHE_SECONDS` | 3600 | Disable all marketplace caching |
| `MARKETPLACE_SALES_CACHE_SECONDS` | 14400 | Disable caching for completed sales |

The first request after expiry fetches fresh listings. Older rows are cleaned up at startup and when
writing a new result. Saved product reports keep their own snapshots. Image recognition calls to Claude
are separate from marketplace lookups.

## Tests

- `backend/`: `python -m pytest` and `python -m ruff check .`, using the Python in `.venv`
- `frontend/`: `npm run typecheck`, `npm test`, `npm run build`
