export type ListingType = "active" | "sold";
export type MatchQuality = "exact" | "approximate" | "unknown";

export interface ComparableListing {
  listing_id: string;
  source: string;
  title: string;
  /** Item price in `currency`, without shipping. */
  price: number;
  currency: string;
  condition: string | null;
  size: string | null;
  listing_type: ListingType;
  product_match: MatchQuality;
  url: string;
  observed_at: string;
  /** When a completed sale ended. Always null for active listings. */
  sold_at: string | null;
  shipping_cost: number | null;
  image_url: string | null;
  /** The marketplace's own price, before currency conversion. */
  original_price: number;
  original_currency: string;
}

/** Which listings the price statistics were calculated from. */
export type StatisticsBasis = "exact" | "exact_and_approximate" | "approximate" | "none";

export interface MarketAnalysis {
  product_id: string;
  currency: string;
  market_summary: {
    lowest_listing: number | null;
    highest_listing: number | null;
    average_listing: number | null;
    median_listing: number | null;
    median_sold_price: number | null;
  };
  demand: {
    score: number | null;
    level: "low" | "moderate" | "high" | "unknown";
    sell_through_rate: number | null;
    /** Completed sales per week. */
    sales_velocity: number | null;
    trend: "increasing" | "stable" | "decreasing" | "unknown";
    confidence: "high" | "medium" | "low" | "insufficient_data";
  };
  comparables: ComparableListing[];
  price_history: Array<{ date: string; median_sold_price: number; sample_size: number }>;
  sources: string[];
  analysis_timestamp: string;
  /** The size and condition the analysis was limited to. Null means all. */
  size: string | null;
  condition: "new" | "used" | null;
  data_quality: {
    sample_size: number;
    exact_matches: number;
    approximate_matches: number;
    active_sample_size: number;
    sold_sample_size: number;
    outliers_excluded: number;
    statistics_basis: StatisticsBasis;
  };
}
