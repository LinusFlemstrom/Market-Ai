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
| Soldgraph | Items for sale on Vinted's Swedish site | `SOLDGRAPH_KEY` |
| eBay | Items for sale | `EBAY_CLIENT_ID`, `EBAY_CLIENT_SECRET` |

Prices are Swedish by default: sales come from Tradera. eBay has no Swedish site, so its sales are only added
if you choose a country with `SOLDGRAPH_EBAY_COUNTRY`.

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

## On a phone, as an app

TAGR can be put on the home screen. It then opens in its own window, with its own icon.

1. Start the API as usual, then start the website in its fast, built form:

   ```powershell
   cd frontend
   npm run build
   npm start
   ```

2. Open the website on the phone, at an address that starts with `https://`. See below.
3. Android (Chrome): tap **Install** on the start page. iPhone: open the **Share** menu, then choose
   **Add to Home Screen**.

Phones only allow the live camera, and Android only installs apps, from `https://` addresses. The website
passes API calls on to the API, so only port 3000 needs an address. If the API runs somewhere else, set
`API_URL` in `frontend/.env.local` before `npm run build`.

Anyone who can open the address can scan, and each scan uses your paid API keys. There is no login yet.

Scans and saved products are kept in the browser. On an iPhone, the app on the home screen has its own
list, separate from Safari's.

## Tests

- `backend/`: `python -m pytest` and `python -m ruff check .`, using the Python in `.venv`
- `frontend/`: `npm run typecheck`, `npm test`, `npm run build`
