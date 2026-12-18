import type { ComparableListing, MarketAnalysis } from "@contracts/market";

export interface RailMark {
  listing: ComparableListing;
  /** Position along the rail, 0 to 100. */
  left: number;
  /** 0 is closest to the rail. */
  level: number;
}

export interface Rail {
  min: number;
  max: number;
  active: RailMark[];
  sold: RailMark[];
  hidden: number;
}

const SLOTS = 48;
const MAX_LEVEL = 7;

/** Places listings along a shared price scale: asking prices and sales each stack away from the rail. */
export function layoutRail(analysis: MarketAnalysis): Rail | null {
  const { market_summary: summary, comparables } = analysis;
  // One extreme listing must not squeeze all others together, so the scale ends where prices get odd.
  const middle = summary.median_sold_price ?? summary.median_listing;
  if (middle === null) return null;
  const visible = comparables.filter((item) => item.price >= middle / 4 && item.price <= middle * 4);
  if (visible.length === 0) return null;

  const prices = visible.map((item) => item.price);
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  const padding = Math.max((high - low) * 0.06, high * 0.02);
  const min = Math.max(0, low - padding);
  const max = high + padding;

  let hidden = comparables.length - visible.length;
  const place = (type: ComparableListing["listing_type"]): RailMark[] => {
    const stacks = new Map<number, number>();
    const marks: RailMark[] = [];
    for (const listing of visible.filter((item) => item.listing_type === type)) {
      const slot = Math.round(((listing.price - min) / (max - min)) * SLOTS);
      const level = stacks.get(slot) ?? 0;
      stacks.set(slot, level + 1);
      if (level > MAX_LEVEL) hidden += 1;
      else marks.push({ listing, left: (slot / SLOTS) * 100, level });
    }
    return marks;
  };
  const active = place("active");
  const sold = place("sold");
  return { min, max, active, sold, hidden };
}

export function positionOn(rail: Rail, price: number): number {
  return ((price - rail.min) / (rail.max - rail.min)) * 100;
}
