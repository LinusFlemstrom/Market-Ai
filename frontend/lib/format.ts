import type { ProductDetails } from "@contracts/product";

export const CURRENCIES = ["SEK", "EUR", "USD", "GBP", "NOK", "DKK"] as const;

export function money(value: number | null, currency: string): string {
  if (value === null) return "No data";
  return new Intl.NumberFormat("sv-SE", { style: "currency", currency, maximumFractionDigits: 0 }).format(value);
}

export function percent(value: number | null): string {
  return value === null ? "No data" : `${value.toLocaleString("en-GB", { maximumFractionDigits: 1 })}%`;
}

export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

/** "2026-11" becomes "Nov". */
export function monthName(month: string): string {
  return new Date(`${month}-15T12:00:00Z`).toLocaleDateString("en-GB", { month: "short" });
}

const SOURCES: Record<string, string> = {
  tradera: "Tradera",
  ebay: "eBay",
  vinted: "Vinted",
  soldgraph: "Soldgraph",
  synthetic: "Synthetic test data",
};

export function sourceName(source: string): string {
  return SOURCES[source] ?? source;
}

export function productTitle(product: ProductDetails): string {
  const combined = [product.brand, product.model].filter(Boolean).join(" ");
  const described = [product.color, product.category].filter(Boolean).join(" ");
  const title = product.name || combined || described || "Unidentified item";
  return title.charAt(0).toUpperCase() + title.slice(1);
}
