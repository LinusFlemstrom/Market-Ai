import type { ProductDetails, ProductIdentification } from "./product";
import type { ComparableListing, MarketAnalysis } from "./market";

export type ProviderState = "ok" | "not_configured" | "unavailable";

export interface ProviderStatus {
  name: string;
  state: ProviderState;
  /** Safe to show to the user. */
  detail: string | null;
}

/**
 * POST /api/v1/identify (multipart/form-data). Send the field `image` one to three times: the item first,
 * then close-ups such as the label. With `product_id`, the photos are added to that earlier scan and the
 * item is identified again from all of them.
 */
export interface IdentifyResponse {
  identification: ProductIdentification;
}

/** POST /api/v1/market/analyze (JSON). Send an edited `product` to correct an identification. */
export interface AnalyzeMarketRequest {
  product_id: string;
  product: ProductDetails;
  currency: string;
  size?: string | null;
  condition?: "new" | "used" | null;
}

/** POST /api/v1/market/analyze and GET /api/v1/market/{product_id} */
export interface AnalyzeMarketResponse {
  analysis: MarketAnalysis;
  providers: ProviderStatus[];
  notices: string[];
}

/** POST /api/v1/market/sales. Shared across the listings in one Discover search. */
export interface SalesRequest {
  query: string;
  currency: string;
}

export interface SalesResponse {
  /** Completed sales within 120 days, before matching against an individual listing. */
  sales: ComparableListing[];
  providers: ProviderStatus[];
  notices: string[];
}

/**
 * POST /api/v1/search (multipart/form-data). Send `query`, `image` or both, plus optional
 * brand, category, size, min_price, max_price and currency.
 */
export interface SearchResponse {
  query: string;
  currency: string;
  /** Set when the search used an image. */
  identification: ProductIdentification | null;
  /** Active listings only. */
  listings: ComparableListing[];
  providers: ProviderStatus[];
  notices: string[];
}

/** GET /api/v1/products/{id} */
export interface ProductResponse {
  identification: ProductIdentification;
  /** The first photo. */
  image_url: string | null;
  /** Up to three photos can be used for one product. */
  photo_count: number;
  created_at: string;
}

/** GET /api/v1/health */
export interface HealthResponse {
  status: "ok" | "degraded";
  service: string;
  version: string;
  database: "ok" | "unavailable";
  recognition: ProviderStatus;
  marketplaces: ProviderStatus[];
  /** True when the server runs on synthetic test data. The UI must say so. */
  synthetic_data: boolean;
}

export interface ApiError {
  error: {
    code: string;
    message: string;
    request_id: string;
  };
}
