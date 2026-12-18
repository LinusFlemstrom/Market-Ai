# Recognition module

Turns a photo into a product: checks and cleans the image, asks the vision provider, and decides whether the
answer is identified, ambiguous or unidentified. Follows `shared/contracts/product.ts`. Called by the central API;
it registers no routes itself.
