import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ListingCard } from "@/features/discovery/search-results";
import { ListingsTable } from "@/features/market/listings-table";
import { CompareTable } from "@/features/saved/compare-table";
import type { Row } from "@/features/saved/saved-logic";
import { api } from "@/lib/api";
import { productResponse, searchResponse } from "@/lib/schemas";
import productExample from "../../shared/examples/product.json";
import searchExample from "../../shared/examples/search.json";

const listing = searchResponse.parse(searchExample).listings[0]!;
const product = productResponse.parse(productExample);

function savedScan(id: string): Row {
  return {
    item: { id, title: "Same model", at: product.created_at, currency: "SEK", soldThen: null, askingThen: null },
    state: {
      status: "ready",
      market: null,
      product: {
        ...product,
        identification: { ...product.identification, product_id: id },
        image_url: `/api/v1/products/${id}/image`,
      },
    },
  };
}

describe("item photos", () => {
  it("uses the same scan-specific source for history and comparison even for identical names", () => {
    const html = renderToStaticMarkup(createElement(CompareTable, { rows: [savedScan("one"), savedScan("two")] }));
    const sources = [...html.matchAll(/<img [^>]*src="([^"]+)"/g)].map((match) => match[1]);
    expect(sources).toEqual([api.scanPhotoUrl("one"), api.scanPhotoUrl("two")]);
    expect(sources[0]).not.toBe(sources[1]);
  });

  it("uses the listing's own photo in both discovery and price reports", () => {
    const image_url = "https://example.com/this-listing.jpg";
    const item = { ...listing, image_url };
    const card = renderToStaticMarkup(createElement(ListingCard, { listing: item }));
    const table = renderToStaticMarkup(createElement(ListingsTable, { listings: [item] }));
    for (const html of [card, table]) expect(html).toContain(`src="${image_url}"`);
  });

  it("shows a missing-photo indicator instead of unrelated artwork", () => {
    const html = renderToStaticMarkup(createElement(ListingCard, { listing: { ...listing, image_url: null } }));
    expect(html).toContain("Photo unavailable");
    expect(html).not.toContain("<img");
    expect(api.imageUrl(null)).toBeNull();
  });
});
