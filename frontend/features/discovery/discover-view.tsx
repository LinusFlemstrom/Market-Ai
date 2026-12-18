"use client";

import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { SearchResponse } from "@contracts/api";
import { Button } from "@/components/ui/button";
import { Field, inputStyles } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { api, messageOf } from "@/lib/api";
import { useCurrency } from "@/lib/storage";
import { PhotoPicker } from "./photo-picker";
import {
  canSearch,
  checkPrices,
  cleanPrice,
  EMPTY_FILTERS,
  hasFilters,
  priceErrorsFound,
  readParams,
  SORT_LABELS,
  sortListings,
  writeParams,
  type DiscoverFilters,
  type SortOrder,
} from "./search-params";
import { ListingCard, PhotoResult, ProviderNotice } from "./search-results";

type Result =
  | { status: "idle" }
  | { status: "loading"; withPhoto: boolean }
  | { status: "error"; message: string }
  | { status: "done"; data: SearchResponse };

const NO_PRICE_ERRORS = { minPrice: null, maxPrice: null };

export function DiscoverView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [currency] = useCurrency();

  const { filters: applied, sort } = readParams(searchParams);
  const key = writeParams(applied);

  const [draft, setDraft] = useState<DiscoverFilters>(applied);
  const [photo, setPhoto] = useState<File | null>(null);
  const [sentPhoto, setSentPhoto] = useState<File | null>(null);
  const [run, setRun] = useState(0);
  const [touched, setTouched] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [result, setResult] = useState<Result>({ status: "idle" });
  // The address this page pushed itself. Any other change came from back, forward or a link.
  const pushed = useRef<string | null>(null);
  const queryInput = useRef<HTMLInputElement>(null);
  const minInput = useRef<HTMLInputElement>(null);
  const maxInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(readParams(new URLSearchParams(key)).filters);
    if (pushed.current !== key) {
      // The photo belonged to another search, so it must not be sent with these words.
      setPhoto(null);
      setSentPhoto(null);
      setTouched(false);
    }
    pushed.current = null;
  }, [key]);

  const appliedErrors = checkPrices(applied.minPrice, applied.maxPrice);
  const blocked = priceErrorsFound(appliedErrors);
  const ready = canSearch(applied, sentPhoto !== null) && !blocked;

  useEffect(() => {
    if (!ready) {
      setResult({ status: "idle" });
      return;
    }
    const filters = readParams(new URLSearchParams(key)).filters;
    const controller = new AbortController();
    setResult({ status: "loading", withPhoto: sentPhoto !== null });
    api
      .search(
        {
          ...filters,
          minPrice: cleanPrice(filters.minPrice),
          maxPrice: cleanPrice(filters.maxPrice),
          image: sentPhoto,
          currency,
        },
        controller.signal,
      )
      .then(
        (data) => {
          if (!controller.signal.aborted) setResult({ status: "done", data });
        },
        (cause: unknown) => {
          if (!controller.signal.aborted) setResult({ status: "error", message: messageOf(cause) });
        },
      );
    return () => controller.abort();
  }, [key, currency, sentPhoto, run, ready]);

  const shownErrors = touched || blocked ? checkPrices(draft.minPrice, draft.maxPrice) : NO_PRICE_ERRORS;

  function apply(filters: DiscoverFilters, nextPhoto: File | null) {
    // "1 200 kr" goes into the address as "1200", so a shared link reads the same everywhere.
    const next = { ...filters, minPrice: cleanPrice(filters.minPrice), maxPrice: cleanPrice(filters.maxPrice) };
    const nextKey = writeParams(next);
    setSentPhoto(nextPhoto);
    if (nextKey === key) {
      setRun((count) => count + 1);
      return;
    }
    pushed.current = nextKey;
    const query = writeParams(next, sort);
    router.push(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    setFormError(null);
    const errors = checkPrices(draft.minPrice, draft.maxPrice);
    if (priceErrorsFound(errors)) {
      (errors.minPrice ? minInput : maxInput).current?.focus();
      return;
    }
    if (!canSearch(draft, photo !== null)) {
      setFormError("Write what you are looking for, or add a photo.");
      queryInput.current?.focus();
      return;
    }
    apply(draft, photo);
  }

  function clearFilters() {
    const next = { ...EMPTY_FILTERS, query: draft.query };
    setDraft(next);
    setTouched(false);
    setFormError(null);
    if (hasFilters(applied)) apply(next, canSearch(next, photo !== null) ? photo : null);
  }

  function changeSort(next: SortOrder) {
    const query = writeParams(applied, next);
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  const set = (field: keyof DiscoverFilters) => (event: { target: { value: string } }) =>
    setDraft((current) => ({ ...current, [field]: event.target.value }));

  return (
    <div className="grid grid-cols-1 gap-8">
      <header>
        <h1 className="text-4xl">Discover</h1>
        <p className="mt-3 max-w-prose text-lg text-muted">
          Find what is for sale now, by words, by photo or both.
        </p>
      </header>

      <form role="search" onSubmit={submit} noValidate className="grid grid-cols-1 gap-5 rounded-md bg-surface p-5 sm:p-6">
        <div>
          <label htmlFor="discover-query" className="mb-1 block text-sm font-medium">
            What are you looking for?
          </label>
          <input
            ref={queryInput}
            id="discover-query"
            type="search"
            placeholder="Leather jacket under 1000 kr"
            value={draft.query}
            onChange={set("query")}
            maxLength={200}
            className={inputStyles}
            aria-describedby={formError ? "discover-form-error" : undefined}
          />
        </div>

        <PhotoPicker photo={photo} onChange={setPhoto} />

        <fieldset>
          <legend className="mb-2 font-semibold">Filters</legend>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            <Field label="Brand" value={draft.brand} onChange={set("brand")} maxLength={100} placeholder="Acne Studios" />
            <Field
              label="Type of item"
              value={draft.category}
              onChange={set("category")}
              maxLength={100}
              placeholder="Jacket"
            />
            <Field label="Size" value={draft.size} onChange={set("size")} maxLength={100} placeholder="M or 42" />
            <Field
              ref={minInput}
              label="Lowest price"
              inputMode="decimal"
              suffix={currency}
              value={draft.minPrice}
              onChange={set("minPrice")}
              error={shownErrors.minPrice}
            />
            <Field
              ref={maxInput}
              label="Highest price"
              inputMode="decimal"
              suffix={currency}
              value={draft.maxPrice}
              onChange={set("maxPrice")}
              error={shownErrors.maxPrice}
            />
          </div>
        </fieldset>

        {formError && (
          <p id="discover-form-error" role="alert" className="text-danger">
            {formError}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={result.status === "loading"}>
            <Search size={18} aria-hidden />
            Search
          </Button>
          <Button variant="secondary" onClick={clearFilters} disabled={!hasFilters(draft) && !hasFilters(applied)}>
            Clear filters
          </Button>
        </div>
      </form>

      <Results
        result={result}
        blocked={blocked}
        sort={sort}
        onSort={changeSort}
        onRetry={() => setRun((count) => count + 1)}
      />
    </div>
  );
}

interface ResultsProps {
  result: Result;
  /** The prices in the address cannot be used, so nothing was searched. */
  blocked: boolean;
  sort: SortOrder;
  onSort: (sort: SortOrder) => void;
  onRetry: () => void;
}

function Results({ result, blocked, sort, onSort, onRetry }: ResultsProps) {
  if (result.status === "idle" && blocked) {
    return <Notice title="Correct the price filter to search">The price filter above cannot be used as it is.</Notice>;
  }
  if (result.status === "idle") {
    return (
      <Notice title="Search to see what is for sale">
        Write what you are looking for, such as “Nike Air Max 90 size 42”, or add a photo of the item. You can
        also write a price limit, such as “jacket under 1000 kr”.
      </Notice>
    );
  }
  if (result.status === "loading") {
    return (
      <p role="status" className="text-muted">
        {result.withPhoto ? "Looking at the photo and searching the marketplaces" : "Searching the marketplaces"}
      </p>
    );
  }
  if (result.status === "error") {
    return (
      <Notice tone="error" title="The search did not work" action={<Button onClick={onRetry}>Try again</Button>}>
        {result.message}
      </Notice>
    );
  }

  const { listings, identification, providers, notices, query } = result.data;
  const sorted = sortListings(listings, sort);
  const answered = providers.some((provider) => provider.state === "ok");
  const hasWords = query.trim() !== "";
  // With an unknown photo and no words there was nothing to search for. The photo result says so.
  const nothingToSearch = identification?.identification_status === "unidentified" && !hasWords;

  return (
    <div className="grid grid-cols-1 gap-6">
      {notices.map((notice) => (
        <Notice key={notice} tone="caution" title={notice} />
      ))}
      <ProviderNotice providers={providers} />
      {identification && <PhotoResult identification={identification} hasWords={hasWords} />}

      {listings.length === 0 ? (
        answered &&
        !nothingToSearch && (
          <Notice title="Nothing for sale matched">
            Try fewer or more general words, or clear some filters.
          </Notice>
        )
      ) : (
        <section aria-labelledby="results" className="grid grid-cols-1 gap-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 id="results" role="status">
                {listings.length} {listings.length === 1 ? "item" : "items"} for sale
              </h2>
              <p className="mt-1 flex items-center gap-2 text-sm text-muted">
                <span className="inline-block size-3 shrink-0 rounded-sm bg-asking" aria-hidden />
                All prices are asking prices, not what items sold for.
              </p>
            </div>
            <div>
              <label htmlFor="discover-sort" className="mb-1 block text-sm font-medium">
                Sort by
              </label>
              <select
                id="discover-sort"
                value={sort}
                onChange={(event) => onSort(event.target.value as SortOrder)}
                className={`${inputStyles} w-auto`}
              >
                {(Object.keys(SORT_LABELS) as SortOrder[]).map((order) => (
                  <option key={order} value={order}>
                    {SORT_LABELS[order]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {sorted.map((listing) => (
              <ListingCard key={`${listing.source}-${listing.listing_id}`} listing={listing} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
