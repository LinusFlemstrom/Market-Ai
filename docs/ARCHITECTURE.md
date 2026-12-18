# Architecture & ownership

## Product flow
Browser camera/upload or text query → FastAPI orchestration → recognition → market intelligence → normalized response → frontend.

## Ownership
See [TEAM_WORKFLOW.md](TEAM_WORKFLOW.md).

## Non-negotiable data rules
1. Active asking prices and completed sale prices are separate populations.
2. Every listing must include its source, URL, observed timestamp, currency, condition and match quality where available.
3. Do not invent prices, demand metrics, listing URLs or identification certainty.
4. Unknown data is `null` / `unknown`, not zero.
5. Every aggregate includes sample counts and data-quality context.
6. Normalize currencies only when a reliable exchange-rate source and timestamp are available.
7. Approximate product matches must not silently count as exact matches.

## Public API ownership
Only the central FastAPI application exposes public routes. Feature modules expose service functions; they must not independently register conflicting public routes.

## Search orchestration
`POST /api/v1/search` accepts either text or image input. The orchestrator calls recognition/candidate generation as needed, then queries market intelligence.

## Listing profit estimates
Opening the first Discover listing starts one shared `POST /api/v1/market/sales` request for the search
words and display currency. The server fetches up to 120 days of completed sales from configured providers
and reuses its marketplace cache. Product reports already include sales and use their own comparables.

The viewer compares each item with other listings, favouring the same size when possible. It uses the
median of at least three similar sales. When that sample is too small, it can show a separate scenario
based on at least three other asking prices in the current results. The source list shows each included
price. For a sold listing, the scenario uses its sale price and the median cost of buying a similar item.

Net profit is the resale price less the purchase price, selling fee, known shipping and other entered
costs. Margin is net profit divided by resale price. The 10% fee is an editable assumption. Users can
enter their own prices and costs even when no automatic estimate is available.

## Marketplace cache

Discover, profit estimates and product reports share successful marketplace responses in the existing
database. Each cache row contains one ordered page of listings in their original currencies, the original
observation times and the provider's completeness flag. Matching, price limits, size filters and currency
conversion run after retrieval. Active, sold and image queries stay separate.

The key hashes the provider, market settings, request type and normalized query or exact prepared photo.
The cache keeps marketplace image URLs. Uploaded photos and API credentials stay out of the table.
Requests for the same key within one server process share a single lookup. Provider errors are retried
on the next request. A successful refresh replaces all listings for that key, including removed items.
See [cache settings](SETUP.md#marketplace-cache) for expiry times.

## Additions to the first contract
The starter contract kept all its fields. These were added, and `shared/contracts/` is the reference:
- Listings: sale date, shipping, picture, and the original price and currency.
- Data quality: separate counts for asking prices and sales, left-out extremes, and what the figures are based on.
- Answers carry the state of each marketplace and notices for the user.
- `GET /api/v1/products/{id}/image` returns the scanned photo.
- `POST /api/v1/identify` takes the field `image` one to three times, for example the whole item and its label.
  With a `product_id` it adds the photos to that earlier scan, identifies the item again from all of them and drops
  the old analysis. A fourth photo gives the error code `too_many_photos`.
- Identification: `evidence` lists what in the photos supports the answer. `photo_count` on a product says how many
  photos it has.
- Market analysis: `size` and `condition` (`new` or `used`) say what the prices are limited to. Both are `null` when
  every item counts. `POST /api/v1/market/analyze` takes the same two fields.
