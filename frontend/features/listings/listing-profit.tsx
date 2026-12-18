"use client";

import { Calculator, ChevronDown, ExternalLink, LoaderCircle, SlidersHorizontal } from "lucide-react";
import type { ComparableListing } from "@contracts/market";
import { CalculatorFields, useCalculator } from "@/features/calculator/calculator";
import { cn } from "@/lib/cn";
import { money, percent, shortDate, sourceName } from "@/lib/format";
import { MIN_COMPARABLES, type Comparison } from "./comparison";

export interface ListingProfitProps {
  listing: ComparableListing;
  comparison?: Comparison | null;
  status?: "loading" | "unavailable";
}

function PriceSources({ comparison }: { comparison: Comparison }) {
  const { items, kind, price } = comparison;
  const sources = [...new Set(items.map((item) => sourceName(item.source)))].join(", ");
  const sold = kind === "sold";
  return (
    <details className="group/prices mt-2 text-sm">
      <summary className="flex min-h-9 list-none items-center gap-1.5 rounded-md font-medium hover:underline">
        <span>
          Median of {items.length} {sold ? "similar sales" : "asking prices"} · {sources}
        </span>
        <ChevronDown size={16} aria-hidden className="shrink-0 group-open/prices:rotate-180" />
      </summary>
      <p className="mb-2 text-muted">
        Median {money(price, items[0]!.currency)}. Similar items can vary in size, version and condition.
      </p>
      <ul className="max-h-60 divide-y divide-line overflow-y-auto rounded-xl bg-white px-3" aria-label="Comparable prices">
        {items.map((item) => (
          <li key={item.source + ":" + item.listing_id} className="flex items-start justify-between gap-2 py-2">
            <div className="min-w-0 wrap-anywhere">
              <p>{item.title}</p>
              <a href={item.url} target="_blank" rel="noopener noreferrer"
                className="inline-flex min-h-8 items-center gap-1 text-brand hover:underline">
                View on {sourceName(item.source)} <ExternalLink size={13} aria-hidden />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </div>
            <div className="text-right">
              <p className={cn("tabular font-semibold whitespace-nowrap", sold ? "text-sold" : "text-asking")}>
                {money(item.price, item.currency)}
              </p>
              {item.sold_at && <p className="text-xs whitespace-nowrap text-muted">{shortDate(item.sold_at)}</p>}
            </div>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function ListingProfit({ listing, comparison, status }: ListingProfitProps) {
  const { currency, price, shipping_cost } = listing;
  const sold = listing.listing_type === "sold";
  const calculator = useCalculator({
    currency,
    purchase: sold ? comparison?.price : price,
    resale: sold ? price : comparison?.price,
    shipping: sold ? null : shipping_cost,
  });
  const { amount, edits, profit, valid } = calculator;
  const custom = Object.keys(edits).length > 0;
  const shippingKnown = !!edits.shipping?.trim() || (edits.shipping === undefined && !sold && shipping_cost !== null);
  const resultColor = profit && profit.net < 0 ? "text-danger" : "text-brand";
  return (
    <section aria-label="Resale estimate" className="mt-4 rounded-2xl border border-brand/10 bg-tint p-4">
      <div aria-live="polite">
        <h3 className="flex items-center gap-2 text-base font-semibold">
          <Calculator size={17} aria-hidden className="text-brand" />
          {custom ? "Your profit estimate" : sold ? "Resale scenario" : "Profit estimate"}
        </h3>
        {profit ? (
          <>
            <dl className="tabular mt-3 grid grid-cols-[1fr_1fr_auto] gap-2 text-sm wrap-anywhere text-muted">
              <div>
                <dt>{sold ? "Buy at" : "Resale"}</dt>
                <dd className="mt-0.5 text-lg font-bold tracking-tight text-ink sm:text-xl">
                  {money(amount(sold ? "purchase" : "resale"), currency)}
                </dd>
              </div>
              <div>
                <dt>{profit.net < 0 ? "Net loss" : "Net profit"}</dt>
                <dd className={cn("mt-0.5 text-lg font-bold tracking-tight sm:text-xl", resultColor)}>{money(profit.net, currency)}</dd>
              </div>
              <div className="text-right">
                <dt>Margin</dt>
                <dd className={cn("mt-0.5 text-lg font-bold tracking-tight sm:text-xl", resultColor)}>{percent(profit.margin)}</dd>
              </div>
            </dl>
            <p className="mt-2 text-sm text-muted">
              {percent(amount("feePercent"))} {edits.feePercent === undefined ? "assumed fee" : "fee"}
              {" · "}{shippingKnown ? `${money(amount("shipping"), currency)} shipping` : "Shipping excluded"}
              {!!amount("other") && ` · ${money(amount("other"), currency)} other costs`}
            </p>
          </>
        ) : !valid ? (
          <p className="mt-2 text-sm">Check the marked amounts to see a margin.</p>
        ) : comparison || custom ? (
          <p className="mt-2 text-sm">Enter a purchase and resale price to calculate the margin.</p>
        ) : status !== "loading" && (
          <p className="mt-2 text-sm">
            Fewer than {MIN_COMPARABLES} comparable prices. Enter a {sold ? "purchase" : "resale"} price to estimate profit.
          </p>
        )}
        {status === "loading" && (
          <p className="mt-2 flex items-center gap-1.5 text-sm text-muted">
            <LoaderCircle aria-hidden size={15} className="motion-safe:animate-spin" />Checking completed sales…
          </p>
        )}
        {status === "unavailable" && <p className="mt-2 text-sm text-muted">Completed sales unavailable.</p>}
        {sold && comparison && !custom && (
          <p className="mt-2 text-sm">Assumes you buy at the median asking price and resell at this sale price.</p>
        )}
        {!sold && comparison?.kind === "active" && edits.resale === undefined && (
          <p className="mt-2 text-sm font-medium text-asking">Based only on asking prices in these results.</p>
        )}
      </div>
      {comparison && <PriceSources comparison={comparison} />}
      <details className="group/edit mt-2 border-t border-brand/15 pt-1">
        <summary className="flex min-h-9 list-none items-center gap-2 rounded-md text-sm font-semibold text-brand hover:text-brand-dark">
          <SlidersHorizontal size={15} aria-hidden />Adjust prices and costs
          <ChevronDown size={16} aria-hidden className="ml-auto group-open/edit:rotate-180" />
        </summary>
        <CalculatorFields calculator={calculator} />
        {profit && (
          <p className="mt-3 text-sm text-muted">
            Total costs {money(profit.costs, currency)}, including {money(profit.fee, currency)} in fees. Return on cost {percent(profit.roi)}.
          </p>
        )}
      </details>
    </section>
  );
}
