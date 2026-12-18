# Part 2: the Saved products page

**Goal:** a reseller can follow products they saved, see whether prices moved, and compare products side by side.

**Address:** `/saved`. Products get there with the **Save** button on a product page.

**Your files:** `frontend/features/saved/` (start in `saved-view.tsx`) and `frontend/tests/saved.test.ts`.

## What to build

1. **List of saved products.** Each shows its photo, name, date saved, median sold price, median asking price,
   demand, and when prices were last checked. The name opens `/product/<id>`.
2. **Price change since saving.** Compare today's median sold price with `soldThen`, as an amount and a
   percentage. Do the same for asking prices with `askingThen`. Show no change when either number is missing
   or the currencies differ.
3. **Update prices** for one product and for all. Run them one after another, not all at once: the
   marketplaces limit how often we may ask. Show progress. One failure must not stop the others.
4. **Remove**, with a way to undo it right after.
5. **Compare.** Pick 2 to 4 products and see them side by side: median sold, median asking, lowest asking,
   demand, trend, number of completed sales, and how reliable the demand figure is. On a phone, the comparison
   may scroll sideways inside its own box.
6. **Sorting:** newest saved, highest sold price, biggest price rise. Products without data go last.
7. **Every state:** nothing saved yet (with a link to scan an item), loading, a product the server no longer
   has, a product without market data, and an error with a way to try again.

## What you can use

| Need | Use |
| --- | --- |
| Saved products | `useSaved()` in `lib/storage.ts` gives `items`, `save` and `remove` |
| Last known prices | `api.market(id, signal)` in `lib/api.ts` |
| Product details and photo | `api.product(id, signal)`, and `api.imageUrl(image_url)` for the address of the photo |
| Fresh prices | `api.analyze({ product_id, product, currency })`, with `product` from `api.product(id)` at `identification.product` |
| Error text and code | `messageOf(error)`, and `ApiFailure` with `.code` |
| Formatting | `money`, `percent`, `shortDate`, `dateTime` in `lib/format.ts` |
| Buttons and messages | `components/ui/` |
| What the answers contain | `shared/contracts/market.ts`, `shared/examples/market.json`, `shared/examples/product.json` |

A saved product looks like this. It lives in the browser (`localStorage`), because TAGR has no accounts:

```ts
{ id: string; title: string; at: string; currency: string; soldThen: number | null; askingThen: number | null }
```

Good to know:

- Error code `product_not_found` means the server no longer has the product. `analysis_not_found` means it has
  no prices yet, so offer **Update prices**.
- When you update prices, keep using the currency the product was saved in, so the comparison stays fair.
- `soldThen` and `askingThen` are the starting point. Do not overwrite them when prices are updated.
- To undo a removal, call `save` with the removed product.

## Trying it with the test data

1. Scan two or three photos that are wider than tall on the start page, and press **Save** on each.
2. The test prices never change, so the change is always 0. To see a rise or a fall, open the browser's
   developer tools, then Application, Local Storage, `tagr.saved`, and edit `soldThen`.
3. For a product the server no longer has, change an `id` in the same place.
4. For a product without data, scan a photo that is taller than wide and correct the model to `nothing`.

## Done when

- [ ] Saving on a product page makes the product appear here, also after a reload
- [ ] Rise, fall, no change and missing data are all shown correctly, not by colour alone
- [ ] Updating all continues when one product fails
- [ ] Remove and undo work
- [ ] Comparing 2, 3 and 4 products works
- [ ] It works at 375 px wide and with the keyboard only
- [ ] There are no errors in the browser console, apart from failed requests you caused on purpose
- [ ] `tests/saved.test.ts` covers the price change, including missing data and different currencies, and the sorting
- [ ] `npm run typecheck`, `npm test` and `npm run build` pass

## Prompt for an AI coding tool

Open the whole project folder in the tool, then paste this:

```text
Build the Saved products page of TAGR. First read START-HERE.md, docs/parts/PART-2-SAVED.md,
shared/contracts/api.ts, shared/contracts/market.ts, shared/examples/market.json,
frontend/lib/, frontend/components/ui/, and frontend/features/market/ for the visual style.

Implement everything under "What to build" in PART-2-SAVED.md.

Limits:
- Only create or edit files in frontend/features/saved/ and frontend/tests/saved.test.ts.
- Use the existing storage hook, API client, types, formatters and UI components. Add no packages.
- Keep the export name SavedView.
- Never invent prices or changes. Show "No data" when a number is missing. Never mix asking prices
  with completed sales, and never compare different currencies.
- Match the product page: same colours, type and spacing. Plain, short wording. No gradients,
  no decorative animation, no buttons that do nothing.
- Put the price change and the sorting in plain functions and test them.

When finished, run npm run typecheck, npm test and npm run build in frontend/, fix what fails, open the
page in a browser, go through "Done when", and tell me honestly what you could not check.
If you need a change outside the allowed files, do not make it. Describe it instead.
```
