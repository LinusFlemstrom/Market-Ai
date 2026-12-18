"use client";

import { useState } from "react";
import type { ComparableListing, ListingType } from "@contracts/market";
import { Button } from "@/components/ui/button";
import { ItemPhoto } from "@/components/ui/item-photo";
import { listingKey, ListingLink } from "@/features/listings/listing-navigation";
import { cn } from "@/lib/cn";
import { money, shortDate, sourceName } from "@/lib/format";

const FIRST = 10;

export function ListingsTable({ listings }: { listings: ComparableListing[] }) {
  const groups = {
    active: listings.filter((item) => item.listing_type === "active"),
    sold: listings.filter((item) => item.listing_type === "sold"),
  };
  const [type, setType] = useState<ListingType>(groups.active.length > 0 ? "active" : "sold");
  const [all, setAll] = useState(false);
  const shown = all ? groups[type] : groups[type].slice(0, FIRST);

  return (
    <div>
      <div role="group" aria-label="Which listings to show" className="mb-4 flex gap-2">
        {(["active", "sold"] as const).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={type === value}
            onClick={() => {
              setType(value);
              setAll(false);
            }}
            className={cn(
              "min-h-11 rounded-md border border-line px-3 text-sm font-semibold transition-colors hover:border-brand",
              type === value && (value === "active" ? "border-asking bg-asking/5 text-asking" : "border-sold bg-tint text-sold"),
            )}
          >
            {value === "active" ? "For sale" : "Sold"} ({groups[value].length})
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <p className="text-muted">No {type === "active" ? "items for sale" : "completed sales"} were found.</p>
      ) : (
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Listings">
          <table className="w-full min-w-[44rem] text-left">
            <thead className="text-sm text-muted">
              <tr className="border-b border-line">
                <th className="py-2 pr-4 font-medium">Listing</th>
                <th className="pr-4 text-right font-medium">Price</th>
                <th className="pr-4 font-medium">Size</th>
                <th className="pr-4 font-medium">Condition</th>
                <th className="pr-4 font-medium">Match</th>
                <th className="font-medium">{type === "active" ? "Checked" : "Sold"}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((item) => (
                <tr key={listingKey(item)} className="relative border-b border-line align-top hover:bg-paper">
                  <td className="py-3 pr-4">
                    <ListingLink
                      listing={item}
                      className="flex items-center gap-3 font-medium underline-offset-4 after:absolute after:inset-0 hover:text-brand hover:underline"
                    >
                      <ItemPhoto src={item.image_url} alt="" className="size-14" />
                      <span>
                        {item.title}
                        <span className="block text-sm font-normal text-muted">{sourceName(item.source)}</span>
                      </span>
                    </ListingLink>
                  </td>
                  <td className="tabular py-3 pr-4 text-right whitespace-nowrap">
                    <span className={cn("font-semibold", type === "active" ? "text-asking" : "text-sold")}>{money(item.price, item.currency)}</span>
                    {item.original_currency !== item.currency && (
                      <p className="text-sm text-muted">{money(item.original_price, item.original_currency)}</p>
                    )}
                    {item.shipping_cost !== null && (
                      <p className="text-sm text-muted">+ {money(item.shipping_cost, item.currency)} shipping</p>
                    )}
                  </td>
                  <td className="py-3 pr-4">{item.size ?? "Not stated"}</td>
                  <td className="py-3 pr-4 capitalize">{item.condition ?? "Not stated"}</td>
                  <td className="py-3 pr-4">{item.product_match === "exact" ? "Exact" : item.product_match === "approximate" ? "Similar" : "Unknown"}</td>
                  <td className="py-3 whitespace-nowrap">{shortDate(item.sold_at ?? item.observed_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {groups[type].length > shown.length && (
        <Button variant="secondary" className="mt-4" onClick={() => setAll(true)}>
          Show all {groups[type].length}
        </Button>
      )}
    </div>
  );
}
