import { ExternalLink, Ruler, Shirt, Store, Truck } from "lucide-react";
import type { MatchQuality } from "@contracts/market";
import { ItemPhoto } from "@/components/ui/item-photo";
import { cn } from "@/lib/cn";
import { dateTime, money, shortDate, sourceName } from "@/lib/format";
import { ListingProfit, type ListingProfitProps } from "./listing-profit";

export const MATCH: Record<MatchQuality, string> = {
  exact: "Exact match",
  approximate: "Similar item",
  unknown: "Match not checked",
};

export function ListingDetails({ listing, comparison, status }: ListingProfitProps) {
  const { currency, price, shipping_cost: shipping, source, sold_at } = listing;
  const sold = listing.listing_type === "sold";
  const marketplace = sourceName(source);
  // Keep the exact photo ID and fall back to the search thumbnail if the large file is unavailable.
  const fullSrc = listing.image_url?.replace(/^https:\/\/img\.tradera\.net\/thumbs\//, "https://img.tradera.net/images/");

  return (
    <article className="p-4 sm:p-6">
      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-[1fr_1.14fr] md:gap-7">
        <ItemPhoto
          src={listing.image_url}
          fullSrc={fullSrc}
          alt={listing.title}
          zoom
          className="h-[clamp(10rem,28dvh,20rem)] w-full rounded-2xl md:sticky md:top-24 md:h-[clamp(20rem,64dvh,34rem)]"
        />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3 text-sm font-semibold">
            <span className={cn("rounded-full px-3 py-1", sold ? "bg-tint text-sold" : "bg-asking/10 text-asking")}>
              {sold ? "Sold" : "For sale"}
            </span>
            <span className="inline-flex items-center gap-1.5 text-muted">
              <Store size={16} aria-hidden />{marketplace}
            </span>
          </div>
          <h2 id="listing-title" className="my-2 text-2xl leading-tight wrap-anywhere sm:text-3xl">
            {listing.title}
          </h2>
          <p className="text-sm text-muted">{sold ? "Sold for" : "Asking price"}</p>
          <p className={cn("tabular text-4xl font-bold tracking-tight", sold ? "text-sold" : "text-asking")}>
            {money(price, currency)}
            {listing.original_currency !== currency && (
              <span className="ml-2 text-base font-medium tracking-normal text-muted">
                ({money(listing.original_price, listing.original_currency)})
              </span>
            )}
          </p>
          <ListingProfit listing={listing} comparison={comparison} status={status} />
          <dl className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-paper p-3.5">
              <dt className="flex items-center gap-2 text-sm text-muted"><Ruler size={16} aria-hidden />Size</dt>
              <dd className="mt-1 font-semibold wrap-anywhere">{listing.size || "Not stated"}</dd>
            </div>
            <div className="rounded-xl bg-paper p-3.5">
              <dt className="flex items-center gap-2 text-sm text-muted"><Shirt size={16} aria-hidden />Condition</dt>
              <dd className="mt-1 font-semibold wrap-anywhere first-letter:uppercase">{listing.condition?.replaceAll("_", " ") || "Not stated"}</dd>
            </div>
            <div className="col-span-2 flex items-center justify-between gap-2 pt-1">
              <dt className="flex items-center gap-2 text-muted"><Truck size={17} aria-hidden />Shipping</dt>
              <dd className="tabular font-medium">{shipping === null ? "Not stated" : money(shipping, currency)}</dd>
            </div>
            {shipping !== null && (
              <div className="col-span-2 flex justify-between gap-2 border-t border-line pt-3 font-semibold">
                <dt>Including shipping</dt>
                <dd className="tabular">{money(price + shipping, currency)}</dd>
              </div>
            )}
          </dl>
          <p className="mt-4 text-sm text-muted">
            {sold && sold_at ? `Sold ${shortDate(sold_at)}` : `Price checked ${dateTime(listing.observed_at)}`}
            {" · "}{MATCH[listing.product_match]}
          </p>
          <a
            href={listing.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-semibold text-brand underline-offset-4 hover:underline"
          >
            {source === "synthetic" ? "Open example listing" : `View on ${marketplace}`}
            <ExternalLink size={16} aria-hidden />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        </div>
      </div>
    </article>
  );
}
