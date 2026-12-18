import type { ComparableListing } from "@contracts/market";
import type { IdentificationCandidate } from "@contracts/product";
import { parseAmount } from "@/lib/profit";

/** What the address bar holds: the words and the filters. A photo cannot be kept in a URL. */
export interface DiscoverFilters {
  query: string;
  brand: string;
  category: string;
  size: string;
  minPrice: string;
  maxPrice: string;
}

export type SortOrder = "match" | "price-asc" | "price-desc";

export const SORT_LABELS: Record<SortOrder, string> = {
  match: "Best match",
  "price-asc": "Lowest price",
  "price-desc": "Highest price",
};

export const EMPTY_FILTERS: DiscoverFilters = { query: "", brand: "", category: "", size: "", minPrice: "", maxPrice: "" };

/** Short names in the URL, so a shared link stays readable. */
const KEYS: Record<keyof DiscoverFilters, string> = {
  query: "q",
  brand: "brand",
  category: "type",
  size: "size",
  minPrice: "min",
  maxPrice: "max",
};

const FIELDS = Object.keys(KEYS) as (keyof DiscoverFilters)[];

function isSortOrder(value: string | null): value is SortOrder {
  return value !== null && value in SORT_LABELS;
}

export function readParams(params: { get(name: string): string | null }): { filters: DiscoverFilters; sort: SortOrder } {
  const filters = { ...EMPTY_FILTERS };
  for (const field of FIELDS) filters[field] = (params.get(KEYS[field]) ?? "").slice(0, 200);
  const sort = params.get("sort");
  return { filters, sort: isSortOrder(sort) ? sort : "match" };
}

/** Builds the query string without the leading "?". Empty fields and the default sort are left out. */
export function writeParams(filters: DiscoverFilters, sort: SortOrder = "match"): string {
  const params = new URLSearchParams();
  for (const field of FIELDS) {
    const value = filters[field].trim();
    if (value) params.set(KEYS[field], value);
  }
  if (sort !== "match") params.set("sort", sort);
  return params.toString();
}

export function hasFilters(filters: DiscoverFilters): boolean {
  return FIELDS.some((field) => field !== "query" && filters[field].trim() !== "");
}

/** The server needs words (query, brand or type) or a photo to search. */
export function canSearch(filters: DiscoverFilters, hasPhoto: boolean): boolean {
  return hasPhoto || [filters.query, filters.brand, filters.category].some((value) => value.trim() !== "");
}

export interface PriceErrors {
  minPrice: string | null;
  maxPrice: string | null;
}

/** Null when the field is empty, NaN when it is not a price. "kr" alone is not a price. */
function priceValue(text: string): number | null {
  if (text.trim() === "") return null;
  if (!/\d/.test(text)) return Number.NaN;
  return parseAmount(text) ?? Number.NaN;
}

/** An empty price means "not set". Returns an error for each field that cannot be used. */
export function checkPrices(minPrice: string, maxPrice: string): PriceErrors {
  const min = priceValue(minPrice);
  const max = priceValue(maxPrice);
  const errors: PriceErrors = {
    minPrice: Number.isNaN(min) ? "Write a number, such as 500." : null,
    maxPrice: Number.isNaN(max) ? "Write a number, such as 1500." : null,
  };
  if (min !== null && max !== null && min > max) {
    errors.minPrice = "The lowest price is above the highest.";
  }
  return errors;
}

export function priceErrorsFound(errors: PriceErrors): boolean {
  return errors.minPrice !== null || errors.maxPrice !== null;
}

/** Turns a typed price into what the server reads: "1 200 kr" becomes "1200". Empty stays empty. */
export function cleanPrice(text: string): string {
  const value = priceValue(text);
  return value === null || Number.isNaN(value) ? "" : String(value);
}

/** A photo and the address of the search it was sent with. */
export interface SentPhoto<T> {
  key: string;
  photo: T;
}

/**
 * The photo to send for the address now shown. A photo belongs to the search it was sent with, so
 * it is never sent with other words, for example after Back or before a new address has arrived.
 */
export function photoFor<T>(sent: SentPhoto<T> | null, key: string): T | null {
  return sent !== null && sent.key === key ? sent.photo : null;
}

/** Best match keeps the server's order. The sort is stable, so equal prices keep that order too. */
export function sortListings(listings: ComparableListing[], order: SortOrder): ComparableListing[] {
  if (order === "match") return listings;
  const direction = order === "price-asc" ? 1 : -1;
  return listings
    .map((listing, index) => ({ listing, index }))
    .sort((a, b) => (a.listing.price - b.listing.price) * direction || a.index - b.index)
    .map(({ listing }) => listing);
}

/** Candidate names often start with the brand already: "Testmarke Sample Runner 95". */
export function candidateName(candidate: IdentificationCandidate): string {
  const name = candidate.name.trim();
  if (!candidate.brand || name.toLowerCase().startsWith(candidate.brand.toLowerCase())) return name;
  return `${candidate.brand} ${name}`;
}

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const PHOTO_MAX_MB = 10;

/** Null when the file can be sent, otherwise what is wrong with it. */
export function checkPhoto(file: { type: string; size: number }): string | null {
  if (!PHOTO_TYPES.includes(file.type)) return "Use a JPEG, PNG or WEBP photo.";
  if (file.size > PHOTO_MAX_MB * 1024 * 1024) return `The photo is over ${PHOTO_MAX_MB} MB. Use a smaller one.`;
  return null;
}
