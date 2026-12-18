import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ComparableListing } from "@contracts/market";
import { ListingCard } from "@/features/discovery/search-results";
import { ListingDetails } from "@/features/listings/listing-details";
import { listingKey, listingQuery } from "@/features/listings/listing-navigation";
import { ListingsTable } from "@/features/market/listings-table";
import { PriceRail } from "@/features/market/price-rail";
import { money } from "@/lib/format";
import { marketResponse } from "@/lib/schemas";
import marketExample from "../../shared/examples/market.json";

const { analysis } = marketResponse.parse(marketExample);
const item: ComparableListing = {
  ...analysis.comparables.find((listing) => listing.listing_type === "active")!,
  listing_id: "123",
  source: "tradera",
  image_url: "https://img.tradera.net/thumbs/123/photo.jpg",
  url: "https://www.tradera.com/item/123",
};

function details(overrides: Partial<ComparableListing> = {}) {
  return renderToStaticMarkup(createElement(ListingDetails, { listing: { ...item, ...overrides } }));
}

describe("in-app listing links", () => {
  it("keeps the query, filters and sort when stepping through results and closing", () => {
    const search = "?q=Air+Max&size=42&max=900&sort=price-asc";
    const next = { ...item, listing_id: "x/y?&size=5#test" };
    const selected = listingQuery(listingQuery(search, item), next);
    expect(new URLSearchParams(selected).getAll("listing")).toEqual([listingKey(next)]);
    expect(listingQuery(selected, null)).toBe(search);
    expect(listingQuery(listingQuery("", item), null)).toBe("");
  });

  it("distinguishes overlapping marketplace IDs and completed sales", () => {
    expect(listingKey(item)).not.toBe(listingKey({ ...item, source: "vinted" }));
    expect(listingKey(item)).not.toBe(listingKey({ ...item, listing_type: "sold" }));
  });

  it("opens the same TAGR interface from cards, report rows and chart markers", () => {
    const listings = [item];
    const views = [
      createElement(ListingCard, { listing: item }),
      createElement(ListingsTable, { listings }),
      createElement(PriceRail, { analysis: { ...analysis, comparables: listings }, price: null }),
    ];
    for (const view of views) {
      const html = renderToStaticMarkup(view);
      expect(html).toContain('href="?listing=tradera%3Aactive%3A123"');
      expect(html).toContain('aria-haspopup="dialog"');
      expect(html).not.toContain(item.url);
      expect(html).not.toContain('target="_blank"');
    }
  });
});

describe("listing details", () => {
  it("keeps the photo ID, offers a separate marketplace link and includes known shipping", () => {
    const html = details({ shipping_cost: 49, price: 725.5 });
    expect(html).toContain('src="https://img.tradera.net/images/123/photo.jpg"');
    expect(html).toContain('href="' + item.url + '" target="_blank"');
    expect(html).toContain("View on Tradera");
    expect(html).toContain("Asking price");
    expect(html).toContain(money(774.5, "SEK"));
    expect(html).toContain('value="725.5"');
    expect(html).toContain('value="49"');
  });

  it("preserves other sources and distinguishes missing shipping from free shipping", () => {
    const image_url = "https://example.com/thumbs/123/photo.jpg";
    const html = details({ image_url, shipping_cost: null });
    expect(html).toContain('src="' + image_url + '"');
    expect(html).not.toContain("Including shipping");
    expect(details({ shipping_cost: 0 })).toContain("Including shipping");
  });

  it("shows a completed sale with the original currency and an honest missing-photo state", () => {
    const html = details({
      listing_type: "sold", sold_at: "2026-03-05T12:00:00Z", image_url: null,
      original_currency: "EUR", original_price: 80, shipping_cost: 56,
    });
    expect(html).toContain("Sold for");
    expect(html).not.toContain("Asking price");
    expect(html).toContain(money(80, "EUR"));
    expect(html).toContain("Photo unavailable");
    expect(html).not.toContain('value="56"');
  });
});
