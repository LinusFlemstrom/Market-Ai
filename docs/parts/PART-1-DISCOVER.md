# Part 1: the Discover page

**Goal:** someone without the item in front of them can find what is for sale now, by words, by photo or both.

**Address:** `/discover`. The search box on the start page opens `/discover?q=leather+jacket`.

**Your files:** `frontend/features/discovery/` (start in `discover-view.tsx`) and `frontend/tests/discover.test.ts`.

## What to build

1. **Search box**, filled in from `?q=`. If `q` is there when the page opens, search at once.
2. **Photo search.** Choose or drop a photo, see a small preview, remove it. JPEG, PNG or WEBP, 10 MB at most.
   Photo and words can be used together.
3. **Filters:** brand, type of item, size, lowest price, highest price, and a way to clear them all.
   Say so when the lowest price is above the highest, or when a price is not a number.
4. **Address bar.** Words and filters are kept in the URL, so reload, back and a shared link work.
   A photo cannot be in a URL, and that is fine.
5. **Results.** Each listing shows title, price with currency, size, condition, shipping when known,
   marketplace, whether it is an exact or a similar match, and a picture when there is one. Each item opens
   inside TAGR with a separate link to the original listing. Label the results as **asking prices**.
6. **Sorting:** best match (the order the server sends), lowest price, highest price. Sort in the browser.
7. **What the photo showed.** After a photo search, show what TAGR thinks the item is and how sure it is.
   When the status is `ambiguous` or `unidentified`, say that openly.
8. **Every state:** before the first search, loading, no results, an error with a way to try again, a notice
   from the server, and marketplaces that are not connected or did not answer.

## What you can use

| Need | Use |
| --- | --- |
| Search | `api.search(input, signal)` in `lib/api.ts`. Every field of `input` is text except `image`; empty text means "not set" |
| Error text | `messageOf(error)` in `lib/api.ts` |
| Price, marketplace, percent, date | `money`, `sourceName`, `percent`, `shortDate` in `lib/format.ts` |
| Reading a typed price | `parseAmount` in `lib/profit.ts` |
| Chosen currency | `useCurrency()` in `lib/storage.ts` |
| Buttons, fields, messages | `components/ui/` |
| What the answer contains | `shared/contracts/api.ts` (`SearchResponse`) and `shared/examples/search.json` |

Good to know:

- The server also understands limits written as words, such as `jacket under 1000 kr`.
- Price filters are in the currency chosen in the header. Search again when it changes.
- Pass an `AbortSignal` and cancel the old search when a new one starts, or an old answer can replace a new one.
- A grid that holds a wide table needs `grid-cols-1`, otherwise the page is cut off on phones.

## Trying every state with the test data

| Do this | You get |
| --- | --- |
| Search `sample runner` | Results |
| Search `nothing` | No results |
| Photo that is wider than tall (for example 800 × 600) | Identified |
| Photo that is taller than wide (600 × 800) | Uncertain, with other suggestions |
| Square photo | Not identified |
| Very wide photo (900 × 200) | The recognition service fails |
| Stop the server | Connection error |

## Done when

- [ ] Searching by words, by photo and by both works
- [ ] Reload and the back button keep the words and filters
- [ ] Every state in the table above looks right
- [ ] It works at 375 px wide without sideways scrolling, and with the keyboard only
- [ ] There are no errors in the browser console, apart from failed requests you caused on purpose
- [ ] `tests/discover.test.ts` covers the URL reading and writing, the price check and the sorting
- [ ] `npm run typecheck`, `npm test` and `npm run build` pass

## Prompt for an AI coding tool

Open the whole project folder in the tool, then paste this:

```text
Build the Discover page of TAGR. First read START-HERE.md, docs/parts/PART-1-DISCOVER.md,
shared/contracts/api.ts, shared/contracts/market.ts, shared/examples/search.json,
frontend/lib/, frontend/components/ui/, and frontend/features/market/ for the visual style.

Implement everything under "What to build" in PART-1-DISCOVER.md.

Limits:
- Only create or edit files in frontend/features/discovery/ and frontend/tests/discover.test.ts.
- Use the existing API client, types, formatters and UI components. Add no packages.
- Keep the export name DiscoverView.
- Never invent listings, prices or images. Show "No data" or leave out what is missing.
- Match the product page: same colours, type and spacing. Plain, short wording. No gradients,
  no decorative animation, no buttons that do nothing.
- Put URL handling, price validation and sorting in plain functions and test them.

When finished, run npm run typecheck, npm test and npm run build in frontend/, fix what fails, open the
page in a browser, go through "Done when", and tell me honestly what you could not check.
If you need a change outside the allowed files, do not make it. Describe it instead.
```
