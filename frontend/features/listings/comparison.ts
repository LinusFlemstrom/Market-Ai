import type { ComparableListing } from "@contracts/market";

export const MIN_COMPARABLES = 3;

export interface Comparison {
  price: number;
  kind: "sold" | "active";
  items: ComparableListing[];
}

const DESCRIPTORS = new Set([
  "size", "storlek", "strl", "stl", "eu", "eur", "us", "uk", "new", "used", "ny", "nya", "with", "and", "med",
  "black", "svart", "svarta", "white", "vit", "vita", "red", "rod", "blue", "bla", "grey", "gray", "pink", "rosa",
  "herr", "dam", "mens", "womens", "men", "women", "unisex", "kr", "sek",
]);

const clean = (text: string) => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
const sizeOf = (item: ComparableListing) => item.size?.toLowerCase().replace(/^(eur|eu|size)\s*/, "").replace(",", ".").trim();

function category(title: string) {
  if (/\b(?:t[- ]?shirt|tee|hoodie|sweater|shirt|troja|skjorta)\b/.test(title)) return "top";
  if (/\b(?:jeans|pants|trousers|shorts|byxor)\b/.test(title)) return "bottom";
  if (/\b(?:coat|jacket|parka|jacka|kappa)\b/.test(title)) return "jacket";
  if (/\b(?:backpack|bag|handbag|vaska|ryggsack)\b/.test(title)) return "bag";
  if (/\b(?:sneakers?|shoes?|skor|air max|jordan|dunk|yeezy|air force)\b/.test(title)) return "shoes";
  return null;
}

function describe(item: ComparableListing) {
  const size = sizeOf(item);
  const title = clean(item.title)
    .replace(/\b(?:size|storlek|strl|stl|eu|eur|us|uk)\s*[:.]?\s*\d+(?:[.,]\d+)?\b/g, " ")
    .replace(/\b\d+\s*(?:kr|sek)\b/g, " ");
  const words = new Set((title.match(/[a-z0-9]+(?:[.,]\d+)?/g) ?? [])
    .filter((word) => word.replace(",", ".") !== size && !DESCRIPTORS.has(word)));
  const type = category(title);
  const child = /\b(?:kids?|barn|junior|toddler|baby|gs|ps|td)\b/.test(title) ||
    (type === "shoes" && Number(size) >= 16 && Number(size) < 35);
  const excluded = /\b(?:replica|fake|kopia|laces|skosnoren|insoles|box only|empty box|tom kartong|keychain|poster)\b/.test(title)
    || (type === "shoes" && /\b(?:socks|strumpor)\b/.test(title));
  const variants = [...words].filter((word) => /^(?:low|mid|high|mini|platform|golf|plus|pro|ultra)$/.test(word)).sort();
  const models = [...words].filter((word) => /^\d+$|^v\d+$|^\d+v\d+$/.test(word)).sort();
  return { size, words, type, child, excluded, variants: variants.join(" "), models: models.join(" ") };
}

function matches(target: ReturnType<typeof describe>, other: ReturnType<typeof describe>, bothExact: boolean) {
  if (target.excluded || other.excluded || target.child !== other.child) return false;
  if (target.type && other.type && target.type !== other.type) return false;
  if (target.variants !== other.variants || target.models !== other.models) return false;
  if (bothExact) return true;
  // A brand alone or a shared colour is too weak. Require substantial overlap in both directions.
  const shared = [...target.words].filter((word) => other.words.has(word));
  if (shared.length < 2 || !shared.some((word) => /[a-z]/.test(word))) return false;
  const shorter = Math.min(target.words.size, other.words.size);
  const longer = Math.max(target.words.size, other.words.size);
  return shared.length / shorter >= 0.75 && shared.length / longer >= 0.6;
}

function sample(items: ComparableListing[]): Comparison | null {
  if (items.length < MIN_COMPARABLES) return null;
  const sorted = [...items].sort((a, b) => a.price - b.price);
  const cents = (index: number) => Math.round(sorted[index]!.price * 100);
  const median = (cents(Math.floor((sorted.length - 1) / 2)) + cents(Math.floor(sorted.length / 2))) / 2;
  return { items: sorted, price: Math.round(median) / 100, kind: sorted[0]!.listing_type };
}

/** A purchase is compared with completed sales first. For a sold item, model buying a similar one now. */
export function compareListing(item: ComparableListing, candidates: ComparableListing[]): Comparison | null {
  const target = describe(item);
  function typical(kind: Comparison["kind"]) {
    const seen = new Set<string>();
    const pool = candidates.filter((other) => {
      if (other.listing_type !== kind || (kind === "sold" && !other.sold_at)) return false;
      if (other.currency !== item.currency || !Number.isFinite(other.price) || other.price <= 0) return false;
      if (item.source === other.source && item.listing_id === other.listing_id) return false;
      if (other.url === item.url || (other.source === "synthetic") !== (item.source === "synthetic")) return false;
      if (item.condition && other.condition && item.condition !== other.condition) return false;
      const id = other.source + ":" + other.listing_id;
      if (seen.has(id) || seen.has(other.url)) return false;
      const exact = item.product_match === "exact" && other.product_match === "exact";
      if (!matches(target, describe(other), exact)) return false;
      seen.add(id);
      seen.add(other.url);
      return true;
    });
    const exact = pool.filter((other) => item.product_match === "exact" && other.product_match === "exact");
    const preferred = exact.length >= MIN_COMPARABLES ? exact : pool;
    const sameSize = target.size ? preferred.filter((other) => sizeOf(other) === target.size) : [];
    return sample(sameSize) ?? sample(preferred);
  }

  return (item.listing_type === "active" ? typical("sold") : null) ?? typical("active");
}
