import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { ComparableListing, MarketAnalysis } from "@contracts/market";
import { fitWithin, visiblePart } from "@/features/scanner/photos";
import { highestPrice, judgeDeal, middleHalf, pastSales, readDeal } from "@/lib/deal";
import { amountError, parseAmount } from "@/lib/profit";

const file = path.resolve(__dirname, "../../shared/examples/market.json");
const example: MarketAnalysis = JSON.parse(readFileSync(file, "utf8")).analysis;
const sale = (price: number, changes: Partial<ComparableListing> = {}): ComparableListing => ({
  ...example.comparables[0]!,
  listing_id: String(price),
  price,
  listing_type: "sold",
  product_match: "exact",
  ...changes,
});
const analysis = (comparables: ComparableListing[], median: number | null, counted: number): MarketAnalysis => ({
  ...example,
  comparables,
  market_summary: { ...example.market_summary, median_sold_price: median },
  data_quality: { ...example.data_quality, statistics_basis: "exact", sold_sample_size: counted },
});
const FREE = { feePercent: 0, shipping: 0, other: 0 };
const prices = (items: ComparableListing[]) => items.map((item) => item.price);

describe("the sales that count", () => {
  it("never counts asking prices, or similar items next to exact ones", () => {
    const items = [sale(100), sale(900, { listing_type: "active" }), sale(500, { product_match: "approximate" })];
    expect(prices(pastSales(analysis(items, 100, 1)).counted)).toEqual([100]);
  });

  it("leaves out the same extreme price as the server", () => {
    const items = [1, 100, 110, 120].map((price) => sale(price));
    const result = pastSales(analysis(items, 110, 3));
    expect([prices(result.counted), prices(result.extreme), result.agrees]).toEqual([[100, 110, 120], [1], true]);
  });

  it("admits it when the server's figure can't be reproduced", () => {
    expect(pastSales(analysis([sale(100), sale(200)], 999, 2))).toMatchObject({ agrees: false });
  });
});

describe("buy or leave it", () => {
  const sales = [900, 1000, 1100, 1200, 1300].map((price) => sale(price));

  it("counts the past sales that beat the price after all costs", () => {
    // Break-even is (850 + 50) / 0.9 = 1000, and a sale at exactly that price earns nothing.
    const deal = judgeDeal(sales, 1100, 850, { feePercent: 10, shipping: 50, other: 0 }, 0);
    expect(deal).toMatchObject({ total: 5, profitable: 3, typicalProfit: 90, verdict: "close" });
    expect(deal.breakEven).toBeCloseTo(1000);
  });

  it.each([
    [500, 0, "buy"],
    [500, 700, "close"],
    [1000, 0, "close"],
    [1100, 0, "leave"],
    [1500, 0, "leave"],
  ])("at %i with a wanted profit of %i says %s", (price, wanted, verdict) => {
    expect(judgeDeal(sales, 1100, price, FREE, wanted).verdict).toBe(verdict);
  });

  it("gives no verdict on too few sales", () => {
    expect(judgeDeal(sales.slice(0, 4), 1050, 1, FREE, 0).verdict).toBeNull();
    expect(middleHalf(sales.slice(0, 4))).toBeNull();
  });

  it("names a highest price that really gives the wanted profit", () => {
    const costs = { feePercent: 10, shipping: 60, other: 0 };
    const limit = highestPrice(1145, costs, 200)!;
    expect(judgeDeal(sales, 1145, limit, costs, 200).typicalProfit).toBeGreaterThanOrEqual(200);
    expect(judgeDeal(sales, 1145, limit + 1, costs, 200).typicalProfit).toBeLessThan(200);
    expect(highestPrice(100, costs, 200)).toBeNull();
  });

  it("tells an empty price from a price of 0, and stops on text", () => {
    const text = { price: "", wanted: "", feePercent: "10", shipping: "", other: "" };
    expect(readDeal(text)).toMatchObject({ price: null, costs: { feePercent: 10 } });
    expect(readDeal({ ...text, price: "0" })?.price).toBe(0);
    expect(readDeal({ ...text, price: "abc" })).toBeNull();
    expect(amountError("101", true)).toMatch(/over 100%/);
  });

  it.each([
    ["1.200", 1200],
    ["1,200", 1200],
    ["1 200,50 kr", 1200.5],
    ["€12.5", 12.5],
    ["1.2.3", null],
  ])("reads %s as %s", (text, value) => expect(parseAmount(text)).toBe(value));
});

describe("photos", () => {
  it("shrinks large photos and never enlarges small ones", () => {
    expect(fitWithin(4000, 3000, 2000)).toEqual({ width: 2000, height: 1500 });
    expect(fitWithin(800, 600, 2000)).toEqual({ width: 800, height: 600 });
  });

  it("takes only what the viewfinder shows", () => {
    const part = visiblePart({ width: 1920, height: 1080 }, { width: 400, height: 300 });
    expect(part).toEqual({ x: 240, y: 0, width: 1440, height: 1080 });
  });
});
