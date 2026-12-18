"use client";

import { RefreshCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, buttonStyles } from "@/components/ui/button";
import { inputStyles } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { api, ApiFailure, messageOf } from "@/lib/api";
import { useSaved, type SavedProduct } from "@/lib/storage";
import { CompareTable } from "./compare-table";
import { SavedCard } from "./saved-card";
import {
  marketOf,
  MAX_COMPARE,
  SAVED_SORT_LABELS,
  sortRows,
  toggleCompare,
  type Row,
  type RowState,
  type SavedSort,
} from "./saved-logic";

interface Progress {
  total: number;
  done: number;
  failed: number;
}

const LOADING: RowState = { status: "loading" };

function progressText(progress: Progress | null): string {
  if (!progress) return "";
  const { total, done, failed } = progress;
  if (done < total) return `Updating prices: product ${done + 1} of ${total}`;
  if (failed === 0) return `Prices updated for ${total === 1 ? "the product" : `all ${total} products`}.`;
  return `Prices updated for ${total - failed} of ${total} products. ${failed} could not be updated, see below.`;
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

  const statesRef = useRef(states);
  const controller = useRef<AbortController | null>(null);
  const requested = useRef(new Set<string>());
  const undoButton = useRef<HTMLButtonElement>(null);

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
      const market = await api.market(id, signal).catch((cause: unknown) => {
        if (cause instanceof ApiFailure && cause.code === "analysis_not_found") return null;
        throw cause;
      });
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

  /** Asks the marketplaces again, in the currency the product was saved in. True when it worked. */
  const updateOne = useCallback(async (item: SavedProduct): Promise<boolean> => {
    setUpdating(item.id);
    setUpdateErrors(({ [item.id]: _, ...others }) => others);
    try {
      const known = statesRef.current[item.id];
      const product = known?.status === "ready" ? known.product : await api.product(item.id);
      const market = await api.analyze({
        product_id: item.id,
        product: product.identification.product,
        currency: item.currency,
      });
      setStates((current) => ({ ...current, [item.id]: { status: "ready", product, market } }));
      return true;
    } catch (cause) {
      if (cause instanceof ApiFailure && cause.code === "product_not_found") {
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

  async function updateAll() {
    // One after another: the marketplaces limit how often we may ask. A failure moves on to the next.
    const queue = updatable.map((row) => row.item);
    let failed = 0;
    setProgress({ total: queue.length, done: 0, failed: 0 });
    for (const [index, item] of queue.entries()) {
      if (controller.current?.signal.aborted) return;
      if (!(await updateOne(item))) failed += 1;
      setProgress({ total: queue.length, done: index + 1, failed });
    }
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
  }

  const compared = picked
    .map((id) => rows.find((row) => row.item.id === id))
    .filter((row): row is Row => row !== undefined);
  const currencies = new Set(compared.map((row) => marketOf(row)?.analysis.currency).filter(Boolean));

  return (
    <div className="grid grid-cols-1 gap-8">
      <header>
        <h1 className="text-4xl">Saved products</h1>
        <p className="mt-3 max-w-prose text-lg text-muted">
          Follow the prices of products you saved, and compare them side by side. They are kept in this browser
          only.
        </p>
      </header>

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
                    Undo
                  </Button>
                  <Button variant="quiet" onClick={() => setRemoved(null)}>
                    Close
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
                    onClick={() => void updateAll()}
                    disabled={running || updating !== null || anyLoading || updatable.length === 0}
                  >
                    <RefreshCw size={18} aria-hidden />
                    Update all prices
                  </Button>
                  <p role="status" className="mt-2 min-h-6 text-sm">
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
                  <h2 id="compare">Compare</h2>
                  {picked.length > 0 && (
                    <Button variant="quiet" onClick={() => setPicked([])}>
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

              <ul aria-label="Saved products" className="grid grid-cols-1 gap-4">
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
                    onRetry={() => void load(row.item.id)}
                    onRemove={() => removeItem(row.item)}
                    onCompare={() => setPicked((current) => toggleCompare(current, row.item.id))}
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
