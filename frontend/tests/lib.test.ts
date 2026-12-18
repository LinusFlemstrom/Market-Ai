import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { money, monthName, productTitle } from "@/lib/format";
import { calculateProfit, parseAmount } from "@/lib/profit";
import { layoutRail, positionOn } from "@/lib/rail";
import * as schemas from "@/lib/schemas";

const example = (name: string) =>
  JSON.parse(readFileSync(path.resolve(__dirname, `../../shared/examples/${name}.json`), "utf8"));

describe("contracts", () => {
  it.each([
    ["identify", schemas.identifyResponse],
    ["market", schemas.marketResponse],
    ["sales", schemas.salesResponse],
    ["search", schemas.searchResponse],
    ["product", schemas.productResponse],
    ["health", schemas.healthResponse],
  ] as const)("accepts the shared %s example without dropping fields", (name, schema) => {
    expect(schema.parse(example(name))).toEqual(example(name));
  });

  it("rejects listing links that are not web addresses", () => {
    const market = example("market");
    market.analysis.comparables[0].url = "javascript:alert(1)";
    expect(schemas.marketResponse.safeParse(market).success).toBe(false);
  });
});

describe("profit", () => {
  it("subtracts every cost", () => {
    const result = calculateProfit({ purchase: 1000, resale: 1900, feePercent: 10, shipping: 60, other: 40 });
    expect(result).toMatchObject({ fee: 190, costs: 1290, net: 610 });
    expect(result.margin).toBeCloseTo(32.1, 1);
    expect(result.roi).toBeCloseTo(55.5, 1);
  });

  it("shows a loss, and no ratio when there is nothing to divide by", () => {
    expect(calculateProfit({ purchase: 500, resale: 400, feePercent: 0, shipping: 0, other: 0 }).net).toBe(-100);
    const empty = calculateProfit({ purchase: 0, resale: 0, feePercent: 10, shipping: 0, other: 0 });
    expect(empty).toMatchObject({ margin: null, roi: null });
  });

  it.each([
    ["1 200", 1200],
    ["1200,50", 1200.5],
    ["900 kr", 900],
    ["", 0],
    ["abc", null],
    ["-5", null],
  ])("reads %j as %j", (text, value) => expect(parseAmount(text)).toBe(value));
});

describe("price rail", () => {
  const { analysis } = schemas.marketResponse.parse(example("market"));
  const [active] = analysis.comparables;
  const at = (price: number, listing_type: "active" | "sold" = "active") => ({ ...active!, price, listing_type });

  it("keeps asking prices and sales apart, on one scale", () => {
    const rail = layoutRail({ ...analysis, comparables: [at(1000), at(1500), at(900, "sold")] })!;
    expect([rail.active.length, rail.sold.length]).toEqual([2, 1]);
    expect(positionOn(rail, 900)).toBeLessThan(positionOn(rail, 1000));
  });

  it("stacks equal prices and reports what it leaves out", () => {
    const rail = layoutRail({ ...analysis, comparables: [at(1000), at(1000), at(99_999)] })!;
    expect(rail.active.map((mark) => mark.level)).toEqual([0, 1]);
    expect(rail.hidden).toBe(1);
  });

  it("is empty without prices", () => {
    const market_summary = { ...analysis.market_summary, median_sold_price: null, median_listing: null };
    expect(layoutRail({ ...analysis, market_summary, comparables: [] })).toBeNull();
  });
});

describe("format", () => {
  it("never shows a missing price as zero", () => {
    expect(money(null, "SEK")).toBe("No data");
    expect(money(0, "SEK")).toMatch(/^0\s*kr$/);
  });

  it("names months and products", () => {
    expect(monthName("2026-11")).toBe("Nov");
    const none = { name: null, brand: null, category: null, model: null, color: null, gender: null };
    expect(productTitle({ ...none, color: "black", category: "jacket" })).toBe("Black jacket");
    expect(productTitle(none)).toBe("Unidentified item");
  });
});
