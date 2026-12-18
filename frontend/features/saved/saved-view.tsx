"use client";

import { RefreshCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, buttonStyles } from "@/components/ui/button";
import { inputStyles } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { api, ApiFailure, messageOf } from "@/lib/api";
import { productTitle } from "@/lib/format";
import { useSaved, type SavedProduct } from "@/lib/storage";
import { CompareTable } from "./compare-table";
import { SavedCard } from "./saved-card";
import {
  limitsOf,
  marketOf,
  MAX_COMPARE,
  progressText,
  runInOrder,
  SAVED_SORT_LABELS,
  sortRows,
  toggleCompare,
  type Progress,
  type Row,
  type RowState,
  type SavedSort,
} from "./saved-logic";

const LOADING: RowState = { status: "loading" };

/** A button stays focusable while it waits, so keyboard users keep their place. It only looks unavailable. */
const WAITING = "aria-disabled:pointer-events-none aria-disabled:opacity-50";

/** Moves focus to a product's title when the button that has it is about to go away. */
function keepFocusOnCard(id: string) {
  const title = document.getElementById(`saved-title-${id}`);
  if (title?.closest("li")?.contains(document.activeElement)) title.focus();
}

/** The latest prices, or null when the product has none yet. */
function latestMarket(id: string, signal?: AbortSignal) {
  return api.market(id, signal).catch((cause: unknown) => {
    if (cause instanceof ApiFailure && cause.code === "analysis_not_found") return null;
    throw cause;
  });
}

export function SavedView() {
  const { items, save, remove } = useSaved();
  const [hydrated, setHydrated] = useState(false);
  const [states, setStates] = useState<Record<string, RowState>>({});
  const [updating, setUpdating] = useState<string | null>(null);
  const [updateErrors, setUpdateErrors] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState<Progress | null>(null);
  const [sort, setSort] = useState<SavedSort>("newest");
  const [picked, setPicked] = useState<string[]>([]);
  const [removed, setRemoved] = useState<SavedProduct | null>(null);
  const [restored, setRestored] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const statesRef = useRef(states);
  const controller = useRef<AbortController | null>(null);
  const requested = useRef(new Set<string>());
  const undoButton = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const compareHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    statesRef.current = states;
  }, [states]);

  useEffect(() => {
    setHydrated(true);
    const current = new AbortController();
    controller.current = current;
    return () => {
      current.abort();
      // Loads cut short here must start again if the page comes back.
      requested.current.clear();
    };
  }, []);

  const load = useCallback(async (id: string) => {
    const signal = controller.current?.signal;
    setStates((current) => ({ ...current, [id]: LOADING }));
    try {
      const product = await api.product(id, signal);
      const market = await latestMarket(id, signal);
      if (signal?.aborted) return;
      setStates((current) => ({ ...current, [id]: { status: "ready", product, market } }));
    } catch (cause) {
      if (signal?.aborted) return;
      const missing = cause instanceof ApiFailure && cause.code === "product_not_found";
      setStates((current) => ({
        ...current,
        [id]: missing ? { status: "missing" } : { status: "error", message: messageOf(cause) },
      }));
    }
  }, []);

  useEffect(() => {
    for (const item of items) {
      if (requested.current.has(item.id)) continue;
      requested.current.add(item.id);
      void load(item.id);
    }
  }, [items, load]);

  useEffect(() => {
    if (removed) undoButton.current?.focus();
  }, [removed]);

  // After an undo the Undo button is gone, so focus goes to the product that came back.
  useEffect(() => {
    if (!restored) return;
    const title = document.getElementById(`saved-title-${restored}`);
    if (!title) return;
    title.focus();
    setRestored(null);
  }, [restored, items]);

  /**
   * Asks the marketplaces again, in the currency the product was saved in and for the size and condition
   * its prices were limited to. True when it worked.
   */
  const updateOne = useCallback(async (item: SavedProduct, quiet = false): Promise<boolean> => {
    const signal = controller.current?.signal;
    setUpdating(item.id);
    setUpdateErrors(({ [item.id]: _, ...others }) => others);
    try {
      // Read fresh, so a correction or a new limit set on the product page since this page loaded is kept.
      const [product, latest] = await Promise.all([api.product(item.id, signal), latestMarket(item.id, signal)]);
      const market = await api.analyze({
        product_id: item.id,
        product: product.identification.product,
        currency: item.currency,
        ...limitsOf(latest),
      });
      if (signal?.aborted) return false;
      setStates((current) => ({ ...current, [item.id]: { status: "ready", product, market } }));
      if (!quiet) setAnnouncement(`Prices updated for ${productTitle(product.identification.product)}.`);
      return true;
    } catch (cause) {
      if (signal?.aborted) return false;
      if (cause instanceof ApiFailure && cause.code === "product_not_found") {
        keepFocusOnCard(item.id);
        setStates((current) => ({ ...current, [item.id]: { status: "missing" } }));
      } else {
        setUpdateErrors((current) => ({ ...current, [item.id]: messageOf(cause) }));
      }
      return false;
    } finally {
      setUpdating(null);
    }
  }, []);

  const rows: Row[] = items.map((item) => ({ item, state: states[item.id] ?? LOADING }));
  const sorted = sortRows(rows, sort);
  const running = progress !== null && progress.done < progress.total;
  const anyLoading = rows.some((row) => row.state.status === "loading");
  const updatable = sorted.filter((row) => row.state.status === "ready" || row.state.status === "error");
  const cannotUpdateAll = running || updating !== null || anyLoading || updatable.length === 0;

  async function updateAll() {
    const queue = updatable.map((row) => row.item);
    setAnnouncement(`Updating prices for ${queue.length === 1 ? "1 product" : `${queue.length} products`}.`);
    const result = await runInOrder(
      queue,
      (item) => updateOne(item, true),
      setProgress,
      () => controller.current?.signal.aborted ?? false,
    );
    if (result.done === result.total) setAnnouncement(progressText(result));
  }

  function removeItem(item: SavedProduct) {
    remove(item.id);
    setRemoved(item);
    setPicked((current) => current.filter((id) => id !== item.id));
  }

  function undo() {
    if (!removed) return;
    save(removed);
    setRemoved(null);
    setRestored(removed.id);
    setAnnouncement(`Restored ${removed.title}.`);
  }

  function closeNotice() {
    setRemoved(null);
    // The Close button goes away with the message.
    heading.current?.focus();
  }

  function clearComparison() {
    setPicked([]);
    compareHeading.current?.focus();
  }

  const compared = picked
    .map((id) => rows.find((row) => row.item.id === id))
    .filter((row): row is Row => row !== undefined);
  const currencies = new Set(compared.map((row) => marketOf(row)?.analysis.currency).filter(Boolean));

  return (
    <div className="grid grid-cols-1 gap-8">
      <header>
        <h1 ref={heading} tabIndex={-1} className="text-4xl outline-none">
          Saved products
        </h1>
        <p className="mt-3 max-w-prose text-lg text-muted">
          Track prices and compare products saved in this browser.
        </p>
      </header>

      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>

      {!hydrated ? (
        <p role="status">Loading saved products</p>
      ) : (
        <>
          {removed && (
            <Notice
              title={`Removed “${removed.title}”`}
              action={
                <div className="flex gap-2">
                  <Button ref={undoButton} variant="secondary" onClick={undo}>
                    Undo<span className="sr-only"> removing {removed.title}</span>
                  </Button>
                  <Button variant="quiet" onClick={closeNotice}>
                    Close<span className="sr-only"> this message</span>
                  </Button>
                </div>
              }
            />
          )}

          {items.length === 0 ? (
            <Notice
              title="Nothing saved yet"
              action={
                <Link href="/" className={buttonStyles()}>
                  Scan an item
                </Link>
              }
            >
              Scan an item and press Save on its page to follow its prices here.
            </Notice>
          ) : (
            <>
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <Button
                    aria-disabled={cannotUpdateAll}
                    onClick={() => {
                      if (!cannotUpdateAll) void updateAll();
                    }}
                    className={WAITING}
                  >
                    <RefreshCw size={18} aria-hidden />
                    Update all prices
                  </Button>
                  <p className="mt-2 text-sm empty:hidden">
                    {progressText(progress)}
                  </p>
                </div>
                <div>
                  <label htmlFor="saved-sort" className="mb-1 block text-sm font-medium">
                    Sort by
                  </label>
                  <select
                    id="saved-sort"
                    value={sort}
                    onChange={(event) => setSort(event.target.value as SavedSort)}
                    className={`${inputStyles} w-auto`}
                  >
                    {(Object.keys(SAVED_SORT_LABELS) as SavedSort[]).map((order) => (
                      <option key={order} value={order}>
                        {SAVED_SORT_LABELS[order]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <section aria-labelledby="compare" className="rounded-md bg-surface p-5 sm:p-6">
                <div className="flex flex-wrap items-baseline justify-between gap-4">
                  <h2 id="compare" ref={compareHeading} tabIndex={-1} className="outline-none">
                    Compare
                  </h2>
                  {picked.length > 0 && (
                    <Button variant="quiet" onClick={clearComparison}>
                      Clear comparison
                    </Button>
                  )}
                </div>
                {compared.length < 2 ? (
                  <p className="mt-2 text-muted">
                    {compared.length === 0
                      ? `Tick Compare on 2 to ${MAX_COMPARE} products to see them side by side.`
                      : `Tick Compare on at least one more product. You can compare up to ${MAX_COMPARE}.`}
                  </p>
                ) : (
                  <div className="mt-4">
                    {currencies.size > 1 && (
                      <p className="mb-3 text-sm text-muted">
                        These prices are in different currencies and are not converted.
                      </p>
                    )}
                    <CompareTable rows={compared} />
                  </div>
                )}
              </section>

              <h2 id="saved-list" className="sr-only">
                Your saved products
              </h2>
              <ul aria-labelledby="saved-list" className="grid grid-cols-1 gap-4">
                {sorted.map((row) => (
                  <SavedCard
                    key={row.item.id}
                    row={row}
                    busy={updating === row.item.id}
                    locked={running || updating !== null}
                    updateError={updateErrors[row.item.id] ?? null}
                    compared={picked.includes(row.item.id)}
                    compareFull={picked.length >= MAX_COMPARE}
                    onUpdate={() => void updateOne(row.item)}
                    onRetry={() => {
                      keepFocusOnCard(row.item.id);
                      void load(row.item.id);
                    }}
                    onRemove={() => removeItem(row.item)}
                    onCompare={() => {
                      // A missing product's box goes away once it is unticked.
                      if (row.state.status === "missing") keepFocusOnCard(row.item.id);
                      setPicked((current) => toggleCompare(current, row.item.id));
                    }}
                  />
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </div>
  );
}
