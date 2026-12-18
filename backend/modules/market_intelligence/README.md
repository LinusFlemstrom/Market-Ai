# Market intelligence module

Fetches listings through one adapter per marketplace, matches them to the product, and calculates prices and demand.
Follows `shared/contracts/market.ts`. Called by the central API; it registers no routes itself.

To add a marketplace, write an adapter in `adapters/` and register it in `backend/app/services/factory.py`.
