"use client";

import { Bookmark, BookmarkCheck, Pencil, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { AnalyzeMarketResponse, ProductResponse } from "@contracts/api";
import type { ProductDetails } from "@contracts/product";
import { Button, buttonStyles } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { api, ApiFailure, messageOf } from "@/lib/api";
import { percent, productTitle } from "@/lib/format";
import { useCurrency, useSaved } from "@/lib/storage";
import { MarketResults } from "./market-results";
import { ProductEditor } from "./product-editor";

const STATUS = {
  identified: "Identified",
  ambiguous: "Not certain",
  unidentified: "Not identified",
};

export function ProductView({ id }: { id: string }) {
  const [currency] = useCurrency();
  const saved = useSaved();
  const [product, setProduct] = useState<ProductResponse | null>(null);
  const [market, setMarket] = useState<AnalyzeMarketResponse | null>(null);
  const [failure, setFailure] = useState<{ message: string; missing: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);

  const analyze = useCallback(
    async (details: ProductDetails) => {
      setBusy(true);
      setError(null);
      try {
        setMarket(await api.analyze({ product_id: id, product: details, currency }));
        setProduct(await api.product(id));
        setEditing(false);
      } catch (cause) {
        setError(messageOf(cause));
      } finally {
        setBusy(false);
      }
    },
    [id, currency],
  );

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const loaded = await api.product(id, signal);
        const known = await api.market(id, signal).catch((cause: unknown) => {
          if (cause instanceof ApiFailure && cause.code === "analysis_not_found") return null;
          throw cause;
        });
        if (signal.aborted) return;
        setProduct(loaded);
        setMarket(known);
        // An uncertain result waits for the user: prices for the wrong product are worse than none.
        const certain = loaded.identification.identification_status === "identified";
        if (!known && certain) void analyze(loaded.identification.product);
      } catch (cause) {
        if (signal.aborted) return;
        const missing = cause instanceof ApiFailure && cause.code === "product_not_found";
        setFailure({ message: messageOf(cause), missing });
      }
    }
    void load();
    return () => controller.abort();
    // The currency only matters for new analyses, so changing it must not reload the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (failure) {
    return (
      <Notice
        tone="error"
        title={failure.missing ? "This product was not found" : "The product could not be loaded"}
        action={
          failure.missing ? (
            <Link href="/" className={buttonStyles()}>
              Scan an item
            </Link>
          ) : (
            <Button onClick={() => window.location.reload()}>Try again</Button>
          )
        }
      >
        {failure.message}
      </Notice>
    );
  }
  if (!product) return <p role="status">Loading the product</p>;

  const { identification, image_url } = product;
  const { product: details, confidence, identification_status: status } = identification;
  const isSaved = saved.items.some((item) => item.id === id);
  const needsAnswer = !market && status !== "identified";
  const title = productTitle(details);
  const facts = [details.color, details.category, identification.attributes.material].filter(Boolean).join(", ");

  return (
    <div className="grid grid-cols-1 gap-8">
      <header className="flex flex-col gap-6 sm:flex-row sm:items-center">
        {image_url && (
          <img
            src={api.imageUrl(image_url)}
            alt="The photo you scanned"
            className="aspect-square w-40 rounded-md bg-surface object-contain"
          />
        )}
        <div className="min-w-0">
          <h1 className="text-3xl break-words sm:text-4xl">{title}</h1>
          {facts && <p className="mt-2 text-lg text-muted first-letter:uppercase">{facts}</p>}
          <p className="mt-2">
            {STATUS[status]}
            {confidence !== null
              ? `. The image model is ${percent(confidence * 100)} sure.`
              : status === "identified"
                ? " by you."
                : "."}
          </p>
          {!needsAnswer && (
            <div className="mt-4 flex flex-wrap gap-2">
              <Button
                variant="secondary"
                aria-pressed={isSaved}
                onClick={() =>
                  isSaved
                    ? saved.remove(id)
                    : saved.save({
                        id,
                        title,
                        at: new Date().toISOString(),
                        currency: market?.analysis.currency ?? currency,
                        soldThen: market?.analysis.market_summary.median_sold_price ?? null,
                        askingThen: market?.analysis.market_summary.median_listing ?? null,
                      })
                }
              >
                {isSaved ? <BookmarkCheck size={18} aria-hidden /> : <Bookmark size={18} aria-hidden />}
                {isSaved ? "Saved" : "Save"}
              </Button>
              <Button variant="secondary" disabled={busy} onClick={() => analyze(details)}>
                <RefreshCw size={18} aria-hidden />
                Update prices
              </Button>
              <Button variant="secondary" aria-expanded={editing} onClick={() => setEditing(!editing)}>
                <Pencil size={18} aria-hidden />
                Wrong item?
              </Button>
            </div>
          )}
        </div>
      </header>

      {error && (
        <Notice tone="error" title="The prices could not be checked">
          {error}
        </Notice>
      )}

      {(needsAnswer || editing) && (
        <section aria-labelledby="edit">
          <h2 id="edit" className="mb-4">
            {needsAnswer ? "What is this item?" : "Correct the item"}
          </h2>
          {needsAnswer && (
            <p className="mb-4 max-w-prose text-muted">
              The photo was not enough to be sure. Check the details first, so the prices are for the right item.
            </p>
          )}
          <ProductEditor
            identification={identification}
            busy={busy}
            onSubmit={analyze}
            onCancel={needsAnswer ? undefined : () => setEditing(false)}
          />
        </section>
      )}

      {busy && <p role="status">Asking the marketplaces for listings and sales</p>}
      {market && <MarketResults market={market} />}
    </div>
  );
}
