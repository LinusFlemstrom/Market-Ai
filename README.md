# TAGR: AI fashion market intelligence

One photo. The entire market.

TAGR identifies clothes and shoes from a photo, looks up comparable listings and completed sales, and shows
what the item is worth, with a link to every listing behind the numbers.

**Building the Discover or Saved page? Read [START-HERE.md](START-HERE.md).**

## Status

| Part | State |
| --- | --- |
| Scanner, product page, calculator | Built |
| Server, recognition, price statistics | Built |
| Tradera and eBay | Built, not yet tried with real credentials |
| Discover page | [Part 1](docs/parts/PART-1-DISCOVER.md), built and tried with the test data |
| Saved products page | [Part 2](docs/parts/PART-2-SAVED.md), built and tried with the test data |

## Folders

- `frontend/`: website (Next.js, TypeScript)
- `backend/app/`: the only public API (FastAPI)
- `backend/modules/recognition/`: photo to product
- `backend/modules/market_intelligence/`: marketplaces, matching, statistics
- `shared/contracts/`: the data format both sides follow, with examples in `shared/examples/`

See [docs/SETUP.md](docs/SETUP.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and
[docs/TEAM_WORKFLOW.md](docs/TEAM_WORKFLOW.md).
