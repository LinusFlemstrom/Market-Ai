"use client";

import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import type { SalesResponse } from "@contracts/api";
import type { ComparableListing } from "@contracts/market";
import { api } from "@/lib/api";
import { compareListing } from "./comparison";
import { ListingDetails } from "./listing-details";

// A marketplace can report the same ID in both its active listings and its sales.
export function listingKey(item: ComparableListing) {
  return `${item.source}:${item.listing_type}:${item.listing_id}`;
}

export function listingQuery(search: string, listing: ComparableListing | null) {
  const params = new URLSearchParams(search);
  if (listing) params.set("listing", listingKey(listing));
  else params.delete("listing");
  return params.size ? `?${params}` : "";
}

type LinkProps = Omit<ComponentProps<"a">, "href" | "target" | "onClick"> & { listing: ComparableListing };

/** Leave the search and its submitted photo mounted while the user browses listings. */
export function ListingLink({ listing, ...props }: LinkProps) {
  const params = useSearchParams();
  return (
    <a
      {...props}
      href={listingQuery(params?.toString() ?? "", listing)}
      aria-haspopup="dialog"
      onClick={(event) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        window.history.pushState({ tagrListing: true }, "", listingQuery(window.location.search, listing));
      }}
    />
  );
}

function closeListing() {
  // A pasted link might have come from outside TAGR. Only go back for our own history entry.
  if (window.history.state?.tagrListing) {
    window.history.back();
  } else {
    window.history.replaceState(null, "", window.location.pathname + listingQuery(window.location.search, null));
  }
}

interface ViewerProps {
  listings: ComparableListing[];
  backLabel: string;
}

/** Discover has asking prices only. Start one sales lookup on first open, shared even after closing. */
function useSales(query: string | undefined, currency: string | undefined, open: boolean) {
  const [started, setStarted] = useState(false);
  const [result, setResult] = useState<SalesResponse | "error" | null>(null);
  const words = query?.trim().slice(0, 100);
  const enabled = !!words && words.length >= 3 && !!currency;

  useEffect(() => {
    if (enabled && open) setStarted(true);
  }, [enabled, open]);

  useEffect(() => {
    if (!started || !enabled) return;
    const controller = new AbortController();
    const { signal } = controller;
    setResult(null);
    api.sales({ query: words, currency }, signal).then(
      (data) => { if (!signal.aborted) setResult(data); },
      () => { if (!signal.aborted) setResult("error"); },
    );
    return () => controller.abort();
  }, [started, enabled, words, currency]);

  if (!enabled) return { sales: [] };
  if (!result) return { sales: [], status: "loading" as const };
  if (result === "error" || !result.providers.some((provider) => provider.state === "ok")) {
    return { sales: [], status: "unavailable" as const };
  }
  return { sales: result.sales };
}

export function ListingViewer({ listings, backLabel, salesQuery }: ViewerProps & { salesQuery?: string }) {
  const id = useSearchParams().get("listing");
  const item = id ? listings.find((listing) => listingKey(listing) === id) : undefined;
  const lookup = useSales(salesQuery, listings[0]?.currency, !!item);
  if (!id) return null;
  return <ListingDialog item={item} listings={listings} backLabel={backLabel} lookup={lookup} />;
}

interface DialogProps extends ViewerProps {
  item?: ComparableListing;
  lookup: ReturnType<typeof useSales>;
}

function ListingDialog({ item, listings: all, backLabel, lookup }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const listings = all.filter((listing) => listing.listing_type === item?.listing_type);
  const index = item ? listings.indexOf(item) : -1;

  // Close before React removes the dialog so the browser restores focus to the listing link.
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  useLayoutEffect(() => {
    dialog.current?.scrollTo(0, 0);
  }, [item]);

  function step(next: number) {
    const listing = listings[next];
    if (!listing) return;
    window.history.replaceState(
      { tagrListing: Boolean(window.history.state?.tagrListing) },
      "",
      listingQuery(window.location.search, listing),
    );
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="listing-title"
      className="h-dvh max-h-dvh w-full max-w-none overscroll-contain bg-surface shadow-2xl sm:h-fit sm:max-h-[92dvh] sm:w-[94%] sm:max-w-5xl sm:rounded-3xl"
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        closeListing();
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
        if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) closeListing();
      }}
      onKeyDown={(event) => {
        if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
        if ((event.target as Element).closest("dialog") !== event.currentTarget) return;
        if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
        if (event.key === "ArrowRight") step(index + 1);
        if (event.key === "ArrowLeft") step(index - 1);
      }}
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-line bg-white/95 px-3 py-3 backdrop-blur-md sm:px-7">
        <button type="button" onClick={closeListing} className="flex min-h-11 items-center gap-2 rounded-md px-1 text-sm font-semibold text-brand hover:text-brand-dark sm:text-base">
          <ArrowLeft size={18} aria-hidden />{backLabel}
        </button>
        {item && listings.length > 1 && (
          <div className="flex items-center gap-1 sm:gap-2">
            <span className="tabular mr-1 text-sm text-muted" aria-live="polite" aria-atomic="true">
              {index + 1} of {listings.length}
            </span>
            <button type="button" aria-label="Previous listing" onClick={() => step(index - 1)} disabled={index === 0}
              className="grid size-10 place-items-center rounded-full border border-line enabled:hover:bg-tint disabled:opacity-40">
              <ChevronLeft size={18} aria-hidden />
            </button>
            <button type="button" aria-label="Next listing" onClick={() => step(index + 1)} disabled={index === listings.length - 1}
              className="grid size-10 place-items-center rounded-full border border-line enabled:hover:bg-tint disabled:opacity-40">
              <ChevronRight size={18} aria-hidden />
            </button>
          </div>
        )}
      </div>
      {item ? (
        <ListingDetails
          key={listingKey(item)}
          listing={item}
          comparison={lookup.status === "loading" ? null : compareListing(item, [...all, ...lookup.sales])}
          status={lookup.status}
        />
      ) : (
        <div className="p-8">
          <h2 id="listing-title">Listing unavailable</h2>
          <p className="mt-2 text-muted">This item isn’t in the current results. Try a new search or select your search photo again.</p>
        </div>
      )}
    </dialog>
  );
}
