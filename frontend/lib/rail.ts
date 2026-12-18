import type { ComparableListing, MarketAnalysis } from "@contracts/market";

export interface RailMark {
  listing: ComparableListing;
  /** Position along the rail, 0 to 100. Always the exact price, never rounded to a column. */
  left: number;
  /** 0 is closest to the rail. */
  level: number;
}

export interface Rail {
  min: number;
  max: number;
  active: RailMark[];
  sold: RailMark[];
  /** Listings that are not drawn, because their price is far off or too many share one spot. */
  hidden: number;
}

interface RailOptions {
  /** The closest two marks on one level may be, as a share (0 to 100) of the rail. */
  gap?: number;
  /** The most marks that can be stacked on one spot. */
  levels?: number;
  /** A price to keep on the scale, unless that would squeeze the listings into less than half of it. */
  include?: number | null;
}

/** Places listings along a shared price scale: asking prices and sales each stack away from the rail. */
export function layoutRail(
  analysis: MarketAnalysis,
  { gap = 2, levels = 8, include = null }: RailOptions = {},
): Rail | null {
  const { market_summary: summary, comparables } = analysis;
  // One extreme listing must not squeeze all others together, so the scale ends where prices get odd.
  const middle = summary.median_sold_price ?? summary.median_listing;
  if (middle === null) return null;
  const visible = comparables.filter((item) => item.price >= middle / 4 && item.price <= middle * 4);
  if (visible.length === 0) return null;

  const prices = visible.map((item) => item.price);
  let low = Math.min(...prices);
  let high = Math.max(...prices);
  if (include !== null && high - low >= (Math.max(high, include) - Math.min(low, include)) / 2) {
    low = Math.min(low, include);
    high = Math.max(high, include);
  }
  const padding = Math.max((high - low) * 0.05, high * 0.02);
  const min = Math.max(0, low - padding);
  const max = high + padding;

  let hidden = comparables.length - visible.length;
  const place = (type: ComparableListing["listing_type"]): RailMark[] => {
    // Per level, where its last mark is. A mark takes the first level with room, so none overlap.
    const ends: number[] = [];
    const marks: RailMark[] = [];
    const listings = visible.filter((item) => item.listing_type === type).sort((a, b) => a.price - b.price);
    for (const listing of listings) {
      const left = ((listing.price - min) / (max - min)) * 100;
      const free = ends.findIndex((end) => left - end >= gap);
      const level = free === -1 ? ends.length : free;
      if (level >= levels) {
        hidden += 1;
        continue;
      }
      ends[level] = left;
      marks.push({ listing, left, level });
    }
    return marks;
  };
  const active = place("active");
  const sold = place("sold");
  return { min, max, active, sold, hidden };
}

/** Where a price is on the rail. Below 0 or above 100 means it is off the scale. */
export function positionOn(rail: Rail, price: number): number {
  return ((price - rail.min) / (rail.max - rail.min)) * 100;
}

/** Round numbers between two prices, about `count` of them. */
export function priceTicks(min: number, max: number, count: number): number[] {
  const rough = (max - min) / Math.max(count, 1);
  const size = 10 ** Math.floor(Math.log10(Math.max(rough, 1)));
  const step = [1, 2, 5, 10].map((factor) => factor * size).find((candidate) => candidate >= rough) ?? size * 10;
  const ticks: number[] = [];
  for (let tick = Math.ceil(min / step) * step; tick <= max; tick += step) ticks.push(tick);
  return ticks;
}
