/**
 * "Buy or leave it?", answered from completed sales only. An asking price shows what a seller hopes for,
 * not what a buyer paid, so asking prices never count here.
 */
import type { ComparableListing, MarketAnalysis } from "@contracts/market";
import { amountError, calculateProfit, parseAmount } from "./profit";

/** With fewer sales than this, one lucky sale would decide the answer, so there is no verdict. */
export const MIN_SALES = 5;
/** "Buy" needs at least this share of past sales to have made a profit. */
export const SAFE_SHARE = 0.75;

export interface Costs {
  feePercent: number;
  shipping: number;
  other: number;
}

export interface PastSales {
  /** The sales behind the server's typical price, lowest price first. */
  counted: ComparableListing[];
  /** Sales the server left out because their price was extreme. */
  extreme: ComparableListing[];
  /** False when no choice of sales gives the server's typical price. Every sale is counted then. */
  agrees: boolean;
}

/** "buy": most past sales made a profit and the typical one makes what you want. "leave": it makes none. */
export type Verdict = "buy" | "close" | "leave";

export interface Deal {
  total: number;
  /** Past sales that would have made a profit at this price. */
  profitable: number;
  /** Profit when it sells at the typical price. Negative is a loss. */
  typicalProfit: number;
  /** The sale price at which nothing is earned or lost. Infinite when the fee takes everything. */
  breakEven: number;
  /** Null when there are too few sales to say anything. */
  verdict: Verdict | null;
}

/** Everything the user can fill in, as typed. */
export interface DealText {
  price: string;
  wanted: string;
  feePercent: string;
  shipping: string;
  other: string;
}

const toCents = (value: number) => Math.round(value * 100) / 100;

function median(sorted: number[]): number {
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

/** The sales the server based its typical price on, so that "12 of 16" and the price tell one story. */
export function pastSales({ comparables, market_summary, data_quality }: MarketAnalysis): PastSales {
  const onlyExact = data_quality.statistics_basis === "exact";
  const sales = comparables
    .filter((item) => item.listing_type === "sold" && (!onlyExact || item.product_match === "exact"))
    .sort((a, b) => a.price - b.price);
  if (sales.length === 0) return { counted: [], extreme: [], agrees: true };

  // The server says how many extreme prices it left out, not which. They are the lowest and the highest
  // ones, so the split between the two ends that gives the server's own median is the right one.
  const typical = market_summary.median_sold_price;
  const leftOut = sales.length - data_quality.sold_sample_size;
  const spread = (items: ComparableListing[]) => items.at(-1)!.price / items[0]!.price;
  let counted: ComparableListing[] | null = null;
  for (let lowest = 0; lowest <= leftOut; lowest += 1) {
    const kept = sales.slice(lowest, lowest + data_quality.sold_sample_size);
    if (kept.length === 0 || typical === null) continue;
    if (Math.abs(median(kept.map((item) => item.price)) - typical) > 0.011) continue;
    if (!counted || spread(kept) < spread(counted)) counted = kept;
  }
  if (!counted) return { counted: sales, extreme: [], agrees: false };
  const kept = new Set(counted);
  return { counted, extreme: sales.filter((item) => !kept.has(item)), agrees: true };
}

/** Profit from one sale, after the fee and all costs. Negative is a loss. */
export function profitFrom(salePrice: number, price: number, costs: Costs): number {
  return toCents(calculateProfit({ purchase: price, resale: salePrice, ...costs }).net);
}

export function judgeDeal(
  sales: ComparableListing[],
  typicalPrice: number,
  price: number,
  costs: Costs,
  wanted: number,
): Deal {
  const total = sales.length;
  const profitable = sales.filter((sale) => profitFrom(sale.price, price, costs) > 0).length;
  const typicalProfit = profitFrom(typicalPrice, price, costs);
  const keep = 1 - costs.feePercent / 100;

  let verdict: Verdict | null = null;
  if (total >= MIN_SALES) {
    if (typicalProfit <= 0) verdict = "leave";
    else verdict = profitable / total >= SAFE_SHARE && typicalProfit >= wanted ? "buy" : "close";
  }
  return {
    total,
    profitable,
    typicalProfit,
    breakEven: keep > 0 ? (price + costs.shipping + costs.other) / keep : Infinity,
    verdict,
  };
}

/** The most you can pay and still make `wanted` at the typical price. Null when no price does that. */
export function highestPrice(typicalPrice: number, costs: Costs, wanted: number): number | null {
  const price = Math.floor(toCents(profitFrom(typicalPrice, 0, costs) - wanted));
  return price > 0 ? price : null;
}

/** The lowest and highest price of the middle half of the sales. Null when there are too few. */
export function middleHalf(sales: ComparableListing[]): [low: number, high: number] | null {
  if (sales.length < MIN_SALES) return null;
  const prices = sales.map((sale) => sale.price).sort((a, b) => a - b);
  const at = (share: number) => {
    const position = (prices.length - 1) * share;
    const below = prices[Math.floor(position)]!;
    return below + (prices[Math.ceil(position)]! - below) * (position % 1);
  };
  return [at(0.25), at(0.75)];
}

export function dealErrors(text: DealText): Record<keyof DealText, string | null> {
  return {
    price: amountError(text.price),
    wanted: amountError(text.wanted),
    feePercent: amountError(text.feePercent, true),
    shipping: amountError(text.shipping),
    other: amountError(text.other),
  };
}

/** The typed amounts as numbers. `price` is null until one is typed. Null when something is not a number. */
export function readDeal(text: DealText): { price: number | null; wanted: number; costs: Costs } | null {
  if (Object.values(dealErrors(text)).some(Boolean)) return null;
  const amount = (value: string) => parseAmount(value) ?? 0;
  return {
    price: text.price.trim() === "" ? null : amount(text.price),
    wanted: amount(text.wanted),
    costs: {
      feePercent: amount(text.feePercent),
      shipping: amount(text.shipping),
      other: amount(text.other),
    },
  };
}
