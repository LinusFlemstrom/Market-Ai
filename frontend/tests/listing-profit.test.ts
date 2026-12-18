import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ComparableListing } from "@contracts/market";
import { compareListing } from "@/features/listings/comparison";
import { ListingProfit } from "@/features/listings/listing-profit";
import { money } from "@/lib/format";
import { salesResponse, searchResponse } from "@/lib/schemas";
import searchExample from "../../shared/examples/search.json";

const selected: ComparableListing = {
  ...searchResponse.parse(searchExample).listings[0]!,
  source: "tradera", listing_id: "selected", title: "Nike Air Max 90", size: "42", condition: "used",
  price: 375, shipping_cost: null, url: "https://example.com/selected",
};

function comparable(id: string, price: number, overrides: Partial<ComparableListing> = {}): ComparableListing {
  return {
    ...selected, source: "ebay", listing_id: id, url: "https://example.com/" + id, price,
    listing_type: "sold", sold_at: selected.observed_at, ...overrides,
  };
}

const sales = [comparable("a", 399), comparable("b", 450), comparable("c", 640)];
const asking = [500, 300, 900].map((price, i) =>
  comparable("ask" + i, price, { listing_type: "active", sold_at: null, source: "vinted" }),
);

function render(listing: ComparableListing, others: ComparableListing[]) {
  return renderToStaticMarkup(createElement(ListingProfit, {
    listing, comparison: compareListing(listing, others),
  }));
}

describe("per-listing price comparisons", () => {
  it("uses the median of completed sales before other asking prices", () => {
    const result = compareListing(selected, [...asking, ...sales, comparable("d", 100000)]);
    expect(result?.kind).toBe("sold");
    expect(result?.price).toBe(545);
    expect(result?.items).toHaveLength(4);
  });

  it("favours the same size, tolerating different size formats and extra seller text", () => {
    const others = [
      ...sales.map((sale) => ({ ...sale, title: "Nike Air Max 90 sneakers svart EUR 42", size: "EU 42" })),
      comparable("d", 1100, { size: "44" }), comparable("e", 900, { size: null }),
    ];
    expect(compareListing(selected, others)?.price).toBe(450);
  });

  it("rejects other models, children's shoes, accessories, clothing and conflicting condition", () => {
    const others = [
      "Nike Air Max 95", "Nike Air Max 90 kids", "Nike Air Max 90 golf", "Nike Air Max 90 T-shirt",
      "Nike Air Max 90 box only", "Nike Air Max 90 replica", "Adidas Court 90", "Nike Air Max 90 laces",
    ].map((title, i) => comparable(String(i), 2000, { title }));
    others.push(comparable("child", 20, { size: "28" }), comparable("new", 2000, { condition: "new" }));
    expect(compareListing(selected, [...sales, ...others])?.items).toEqual(sales);
  });

  it("does not compare with itself, duplicates, unconverted or invalid prices", () => {
    const item = asking[0]!;
    expect(compareListing(item, [
      item, ...asking, ...asking, { ...item, url: item.url + "?ref=2" },
      { ...item, listing_id: "another" }, { ...item, listing_id: "eur", url: "https://example.com/eur", currency: "EUR" },
      comparable("free", 0), comparable("missing", 80, { sold_at: null }),
    ])).toBeNull();
  });

  it("keeps thin samples separate and labels the fallback as asking prices", () => {
    const twoSales = sales.slice(0, 2);
    expect(compareListing(selected, [...twoSales, ...asking.slice(0, 2)])).toBeNull();
    expect(compareListing(selected, [...twoSales, ...asking])).toMatchObject({ price: 500, kind: "active" });
    expect(render(selected, [...twoSales, ...asking])).toContain("Based only on asking prices");
    expect(render(selected, twoSales)).toContain("Fewer than 3 comparable prices");
  });

  it("ignores a shared brand and partial model name on broad searches", () => {
    const target = { ...selected, title: "Nike Air Max" };
    const force = sales.map((item) => ({ ...item, title: "Nike Air Force" }));
    expect(compareListing(target, force)).toBeNull();
  });

  it("uses the nearest cent for a midpoint and leaves the search order intact", () => {
    const examples = [4, 1, 1.01, 3].map((price, i) => comparable(String(i), price));
    expect(compareListing(selected, examples)?.price).toBe(2.01);
    expect(examples[0]?.price).toBe(4);
  });

  it("rejects active offers in a completed-sales API response", () => {
    expect(salesResponse.safeParse({ sales: asking, providers: [], notices: [] }).success).toBe(false);
  });
});

describe("automatic margin on open", () => {
  it("shows profit after fees, discloses unknown shipping and links every sale", () => {
    const html = render(selected, sales);
    expect(html).toContain("Median of 3 similar sales");
    for (const sale of sales) expect(html).toContain(sale.url);
    expect(html).toContain("Shipping excluded");
    expect(html).toContain("10% assumed fee");
    expect(html).toContain(money(30, "SEK"));
    expect(html).toContain("6.7%");
  });

  it("includes known shipping and shows negative profit and margin", () => {
    const html = render({ ...selected, shipping_cost: 65 }, sales);
    expect(html).toContain("Net loss");
    expect(html).toContain(money(-35, "SEK"));
    expect(html).toContain("-7.8%");
  });

  it("models a repeat sale using the median purchase cost instead of guessing the seller's profit", () => {
    const html = render(comparable("sold", 1000), [...sales, ...asking]);
    expect(html).toContain("Resale scenario");
    expect(html).toContain('value="500"');
    expect(html).toContain("40%");
  });
});
