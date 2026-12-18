import type { AnalyzeMarketResponse, ProductResponse } from "@contracts/api";
import type { MarketAnalysis } from "@contracts/market";
import type { SavedProduct } from "@/lib/storage";

export interface PriceChange {
  /** Today's price minus the price when saved, in `currency`. */
  amount: number;
  /** Null when the old price was 0, because there is nothing to divide by. */
  percent: number | null;
  direction: "up" | "down" | "same";
  currency: string;
}

/**
 * The change from the saved price to today's, in whole units as the prices are shown. Null when either
 * price is missing or the currencies differ: a change across currencies would be made up.
 */
export function priceChange(
  now: number | null,
  nowCurrency: string,
  then: number | null,
  thenCurrency: string,
): PriceChange | null {
  if (now === null || then === null || nowCurrency !== thenCurrency) return null;
  // Otherwise a change of a few öre would read "Down 0 kr".
  const wholeNow = Math.round(now);
  const wholeThen = Math.round(then);
  const amount = wholeNow - wholeThen;
  return {
    amount,
    percent: wholeThen === 0 ? null : (amount / wholeThen) * 100,
    direction: amount > 0 ? "up" : amount < 0 ? "down" : "same",
    currency: nowCurrency,
  };
}

export type RowState =
  | { status: "loading" }
  | { status: "missing" }
  | { status: "error"; message: string }
  | { status: "ready"; product: ProductResponse; market: AnalyzeMarketResponse | null };

export interface Row {
  item: SavedProduct;
  state: RowState;
}

export function marketOf(row: Row): AnalyzeMarketResponse | null {
  return row.state.status === "ready" ? row.state.market : null;
}

export type Limits = Pick<MarketAnalysis, "size" | "condition">;

/** The size and condition the latest prices were limited to, so an update keeps what the product page set. */
export function limitsOf(market: AnalyzeMarketResponse | null): Limits {
  return { size: market?.analysis.size ?? null, condition: market?.analysis.condition ?? null };
}

/** Which items the prices cover. */
export function coverage({ size, condition }: Limits): string {
  if (size === null && condition === null) return "All sizes and conditions";
  if (size === null) return condition === "new" ? "Only new items" : "Only used items";
  return condition === null ? `Only size ${size}` : `Only size ${size}, ${condition}`;
}

export function soldChange(row: Row): PriceChange | null {
  const market = marketOf(row);
  if (!market) return null;
  const { analysis } = market;
  return priceChange(analysis.market_summary.median_sold_price, analysis.currency, row.item.soldThen, row.item.currency);
}

export function askingChange(row: Row): PriceChange | null {
  const market = marketOf(row);
  if (!market) return null;
  const { analysis } = market;
  return priceChange(analysis.market_summary.median_listing, analysis.currency, row.item.askingThen, row.item.currency);
}

export type SavedSort = "newest" | "sold" | "rise";

export const SAVED_SORT_LABELS: Record<SavedSort, string> = {
  newest: "Newest saved",
  sold: "Highest sold price",
  rise: "Biggest price rise",
};

function soldPrice(row: Row): { price: number; currency: string } | null {
  const analysis = marketOf(row)?.analysis;
  const price = analysis?.market_summary.median_sold_price ?? null;
  return analysis && price !== null ? { price, currency: analysis.currency } : null;
}

/**
 * Highest sold price never compares amounts in different currencies: products are grouped by currency,
 * the most common first, and sorted by price inside each group. Biggest rise compares percentages, which
 * works across currencies. Products without data go last, newest saved first.
 */
export function sortRows(rows: Row[], order: SavedSort): Row[] {
  const newest = (a: Row, b: Row) => b.item.at.localeCompare(a.item.at);
  if (order === "newest") return [...rows].sort(newest);

  const counts = new Map<string, number>();
  for (const row of rows) {
    const sold = soldPrice(row);
    if (sold) counts.set(sold.currency, (counts.get(sold.currency) ?? 0) + 1);
  }
  const currencies = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([code]) => code);

  // Each row becomes [group, value]: a lower group comes first, then a higher value.
  const key = (row: Row): [number, number] | null => {
    if (order === "rise") {
      const change = soldChange(row)?.percent ?? null;
      return change === null ? null : [0, change];
    }
    const sold = soldPrice(row);
    return sold ? [currencies.indexOf(sold.currency), sold.price] : null;
  };

  return [...rows].sort((a, b) => {
    const left = key(a);
    const right = key(b);
    if (left === null && right === null) return newest(a, b);
    if (left === null) return 1;
    if (right === null) return -1;
    return left[0] - right[0] || right[1] - left[1] || newest(a, b);
  });
}

export const MAX_COMPARE = 4;

/** Adds or removes a product from the comparison. At most four can be picked. */
export function toggleCompare(picked: string[], id: string): string[] {
  if (picked.includes(id)) return picked.filter((known) => known !== id);
  return picked.length >= MAX_COMPARE ? picked : [...picked, id];
}

export interface Progress {
  total: number;
  done: number;
  failed: number;
}

export function progressText(progress: Progress | null): string {
  if (!progress) return "";
  const { total, done, failed } = progress;
  if (done < total) return `Updating prices: product ${done + 1} of ${total}`;
  if (failed === 0) return `Prices updated for ${total === 1 ? "the product" : `all ${total} products`}.`;
  return `Prices updated for ${total - failed} of ${total} products. ${failed} could not be updated, see below.`;
}

/**
 * Runs the jobs one after another, because the marketplaces limit how often we may ask. A failure moves on
 * to the next job. Once `stopped` says so, no further job starts.
 */
export async function runInOrder<T>(
  jobs: T[],
  run: (job: T) => Promise<boolean>,
  report: (progress: Progress) => void,
  stopped: () => boolean = () => false,
): Promise<Progress> {
  let progress: Progress = { total: jobs.length, done: 0, failed: 0 };
  report(progress);
  for (const job of jobs) {
    if (stopped()) break;
    const worked = await run(job).catch(() => false);
    progress = { ...progress, done: progress.done + 1, failed: progress.failed + (worked ? 0 : 1) };
    report(progress);
  }
  return progress;
}
