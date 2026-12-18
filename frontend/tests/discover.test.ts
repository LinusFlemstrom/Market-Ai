import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  candidateName,
  canSearch,
  checkPhoto,
  checkPrices,
  cleanPrice,
  EMPTY_FILTERS,
  hasFilters,
  photoFor,
  priceErrorsFound,
  readParams,
  sortListings,
  writeParams,
} from "@/features/discovery/search-params";
import * as schemas from "@/lib/schemas";

const example = JSON.parse(readFileSync(path.resolve(__dirname, "../../shared/examples/search.json"), "utf8"));
const { listings } = schemas.searchResponse.parse(example);

describe("address bar", () => {
  it("reads words, filters and sort", () => {
    const params = new URLSearchParams("q=leather+jacket&brand=Acne&type=jacket&size=M&min=100&max=900&sort=price-asc");
    expect(readParams(params)).toEqual({
      filters: { query: "leather jacket", brand: "Acne", category: "jacket", size: "M", minPrice: "100", maxPrice: "900" },
      sort: "price-asc",
    });
  });

  it("fills in what is missing and ignores an unknown sort", () => {
    expect(readParams(new URLSearchParams("sort=cheapest"))).toEqual({ filters: EMPTY_FILTERS, sort: "match" });
  });

  it("writes only what is set, and leaves out the default sort", () => {
    expect(writeParams({ ...EMPTY_FILTERS, query: " runner ", maxPrice: "900" })).toBe("q=runner&max=900");
    expect(writeParams(EMPTY_FILTERS)).toBe("");
    expect(writeParams({ ...EMPTY_FILTERS, query: "a&b" }, "price-desc")).toBe("q=a%26b&sort=price-desc");
  });

  it("reads back what it writes", () => {
    const filters = { query: "jacket under 1000 kr", brand: "Nike", category: "", size: "42", minPrice: "1 200", maxPrice: "" };
    expect(readParams(new URLSearchParams(writeParams(filters, "price-asc")))).toEqual({ filters, sort: "price-asc" });
  });

  it("cuts very long values from the address", () => {
    const long = "a".repeat(500);
    const { filters } = readParams(new URLSearchParams({ q: long, brand: long, min: long }));
    expect(filters.query).toHaveLength(200);
    expect(filters.brand).toHaveLength(200);
    expect(filters.minPrice).toHaveLength(200);
  });

  it("knows when there is something to search for", () => {
    expect(canSearch(EMPTY_FILTERS, false)).toBe(false);
    expect(canSearch({ ...EMPTY_FILTERS, size: "M" }, false)).toBe(false);
    expect(canSearch({ ...EMPTY_FILTERS, brand: "Nike" }, false)).toBe(true);
    expect(canSearch(EMPTY_FILTERS, true)).toBe(true);
    expect(hasFilters({ ...EMPTY_FILTERS, query: "runner" })).toBe(false);
    expect(hasFilters({ ...EMPTY_FILTERS, minPrice: "10" })).toBe(true);
  });
});

describe("price filters", () => {
  it("accepts empty and typed prices", () => {
    expect(checkPrices("", "")).toEqual({ minPrice: null, maxPrice: null });
    expect(checkPrices("1 200", "1500 kr")).toEqual({ minPrice: null, maxPrice: null });
    expect(checkPrices("500", "500")).toEqual({ minPrice: null, maxPrice: null });
  });

  it("says when a price is not a number", () => {
    expect(checkPrices("cheap", "").minPrice).toMatch(/number/);
    expect(checkPrices("", "-5").maxPrice).toMatch(/number/);
  });

  it("needs a digit, so a currency alone is not a price of 0", () => {
    expect(checkPrices("kr", "").minPrice).toMatch(/number/);
    expect(cleanPrice("kr")).toBe("");
    expect(cleanPrice("cheap")).toBe("");
  });

  it("names both prices when neither is a number", () => {
    const errors = checkPrices("cheap", "lots");
    expect(errors.minPrice).toMatch(/number/);
    expect(errors.maxPrice).toMatch(/number/);
    expect(priceErrorsFound(errors)).toBe(true);
    expect(priceErrorsFound(checkPrices("100", ""))).toBe(false);
  });

  it("says when the lowest price is above the highest", () => {
    expect(checkPrices("900", "100")).toEqual({ minPrice: "The lowest price is above the highest.", maxPrice: null });
  });

  it("sends clean numbers and keeps empty as not set", () => {
    expect(cleanPrice("1 200 kr")).toBe("1200");
    expect(cleanPrice("99,50")).toBe("99.5");
    expect(cleanPrice("")).toBe("");
    expect(cleanPrice("0")).toBe("0");
  });
});

describe("sorting", () => {
  const [first] = listings;
  const at = (id: string, price: number) => ({ ...first!, listing_id: id, price });
  const items = [at("a", 500), at("b", 100), at("c", 900), at("d", 100)];
  const ids = (list: typeof items) => list.map((item) => item.listing_id);

  it("keeps the server's order for best match", () => {
    expect(ids(sortListings(items, "match"))).toEqual(["a", "b", "c", "d"]);
  });

  it("sorts by price both ways and keeps equal prices in the server's order", () => {
    expect(ids(sortListings(items, "price-asc"))).toEqual(["b", "d", "a", "c"]);
    expect(ids(sortListings(items, "price-desc"))).toEqual(["c", "a", "b", "d"]);
  });

  it("does not change the list it was given", () => {
    sortListings(items, "price-asc");
    expect(ids(items)).toEqual(["a", "b", "c", "d"]);
  });
});

describe("photo", () => {
  it("accepts JPEG, PNG and WEBP up to 10 MB", () => {
    expect(checkPhoto({ type: "image/webp", size: 10 * 1024 * 1024 })).toBeNull();
    expect(checkPhoto({ type: "image/gif", size: 10 })).toMatch(/JPEG/);
    expect(checkPhoto({ type: "image/jpeg", size: 10 * 1024 * 1024 + 1 })).toMatch(/10 MB/);
  });

  it("names other suggestions without repeating the brand", () => {
    expect(candidateName({ name: "Testmarke Sample Runner 95", brand: "Testmarke", confidence: 0.3 })).toBe(
      "Testmarke Sample Runner 95",
    );
    expect(candidateName({ name: "Court", brand: "Otherbrand", confidence: 0.1 })).toBe("Otherbrand Court");
    expect(candidateName({ name: "Runner", brand: null, confidence: 0.1 })).toBe("Runner");
  });
});

describe("photo sent with a search", () => {
  const photo = { name: "jacket.jpg" };
  const jacket = writeParams({ ...EMPTY_FILTERS, query: "jacket" });
  const sent = { key: jacket, photo };

  it("goes only with the words it was sent with", () => {
    expect(photoFor(sent, jacket)).toBe(photo);
    expect(photoFor(sent, writeParams({ ...EMPTY_FILTERS, query: "jacket", brand: "Acne" }))).toBeNull();
    expect(photoFor(sent, "")).toBeNull();
    expect(photoFor(null, jacket)).toBeNull();
  });

  it("stays when only the sort changes, because the sort is not part of the search", () => {
    const sorted = readParams(new URLSearchParams(writeParams({ ...EMPTY_FILTERS, query: "jacket" }, "price-asc")));
    expect(photoFor(sent, writeParams(sorted.filters))).toBe(photo);
  });
});
