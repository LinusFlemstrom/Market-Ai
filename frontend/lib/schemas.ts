/**
 * Runtime checks for API answers. `satisfies z.ZodType<...>` ties every schema to shared/contracts, so
 * the build fails when the two differ.
 */
import { z } from "zod";
import type {
  AnalyzeMarketResponse,
  ApiError,
  HealthResponse,
  IdentifyResponse,
  ProductResponse,
  ProviderStatus,
  SalesResponse,
  SearchResponse,
} from "@contracts/api";
import type { ComparableListing, MarketAnalysis } from "@contracts/market";
import type { ProductIdentification } from "@contracts/product";

const text = z.string().nullable();
const number = z.number().nullable();

const identification = z.object({
  product_id: z.string(),
  identification_status: z.enum(["identified", "ambiguous", "unidentified"]),
  product: z.object({ name: text, brand: text, category: text, model: text, color: text, gender: text }),
  confidence: number,
  attributes: z.object({
    size: text,
    material: text,
    condition: z.enum(["new", "like_new", "good", "fair", "poor", "unknown"]),
  }),
  identification_candidates: z.array(z.object({ name: z.string(), brand: text, confidence: z.number() })),
  search_terms: z.array(z.string()),
  evidence: z.array(z.string()),
}) satisfies z.ZodType<ProductIdentification>;

const listing = z.object({
  listing_id: z.string(),
  source: z.string(),
  title: z.string(),
  price: z.number(),
  currency: z.string(),
  condition: text,
  size: text,
  listing_type: z.enum(["active", "sold"]),
  product_match: z.enum(["exact", "approximate", "unknown"]),
  // Links are rendered, so anything but a web address is rejected here.
  url: z.url({ protocol: /^https?$/ }),
  observed_at: z.string(),
  sold_at: text,
  shipping_cost: number,
  image_url: text,
  original_price: z.number(),
  original_currency: z.string(),
}) satisfies z.ZodType<ComparableListing>;

const provider = z.object({
  name: z.string(),
  state: z.enum(["ok", "not_configured", "unavailable"]),
  detail: text,
}) satisfies z.ZodType<ProviderStatus>;

const analysis = z.object({
  product_id: z.string(),
  currency: z.string(),
  market_summary: z.object({
    lowest_listing: number,
    highest_listing: number,
    average_listing: number,
    median_listing: number,
    median_sold_price: number,
  }),
  demand: z.object({
    score: number,
    level: z.enum(["low", "moderate", "high", "unknown"]),
    sell_through_rate: number,
    sales_velocity: number,
    trend: z.enum(["increasing", "stable", "decreasing", "unknown"]),
    confidence: z.enum(["high", "medium", "low", "insufficient_data"]),
  }),
  comparables: z.array(listing),
  price_history: z.array(
    z.object({ date: z.string(), median_sold_price: z.number(), sample_size: z.number() }),
  ),
  sources: z.array(z.string()),
  analysis_timestamp: z.string(),
  size: text,
  condition: z.enum(["new", "used"]).nullable(),
  data_quality: z.object({
    sample_size: z.number(),
    exact_matches: z.number(),
    approximate_matches: z.number(),
    active_sample_size: z.number(),
    sold_sample_size: z.number(),
    outliers_excluded: z.number(),
    statistics_basis: z.enum(["exact", "exact_and_approximate", "approximate", "none"]),
  }),
}) satisfies z.ZodType<MarketAnalysis>;

export const identifyResponse = z.object({ identification }) satisfies z.ZodType<IdentifyResponse>;

export const marketResponse = z.object({
  analysis,
  providers: z.array(provider),
  notices: z.array(z.string()),
}) satisfies z.ZodType<AnalyzeMarketResponse>;

export const salesResponse = z.object({
  sales: z.array(listing.extend({ listing_type: z.literal("sold"), sold_at: z.string() })),
  providers: z.array(provider),
  notices: z.array(z.string()),
}) satisfies z.ZodType<SalesResponse>;

export const searchResponse = z.object({
  query: z.string(),
  currency: z.string(),
  identification: identification.nullable(),
  listings: z.array(listing),
  providers: z.array(provider),
  notices: z.array(z.string()),
}) satisfies z.ZodType<SearchResponse>;

export const productResponse = z.object({
  identification,
  image_url: text,
  photo_count: z.number(),
  created_at: z.string(),
}) satisfies z.ZodType<ProductResponse>;

export const healthResponse = z.object({
  status: z.enum(["ok", "degraded"]),
  service: z.string(),
  version: z.string(),
  database: z.enum(["ok", "unavailable"]),
  recognition: provider,
  marketplaces: z.array(provider),
  synthetic_data: z.boolean(),
}) satisfies z.ZodType<HealthResponse>;

export const apiError = z.object({
  error: z.object({ code: z.string(), message: z.string(), request_id: z.string() }),
}) satisfies z.ZodType<ApiError>;
