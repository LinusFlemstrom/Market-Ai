"use client";

import { Bookmark, BookmarkCheck, Pencil, RefreshCw, ScanLine } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { AnalyzeMarketResponse, ProductResponse } from "@contracts/api";
import type { ProductDetails, ProductIdentification } from "@contracts/product";
import { useTestData } from "@/components/test-data";
import { Button, buttonStyles } from "@/components/ui/button";
import { ItemPhoto } from "@/components/ui/item-photo";
import { Notice } from "@/components/ui/notice";
import { AddTagPhoto } from "@/features/scanner/add-tag-photo";
import { MAX_PHOTOS } from "@/features/scanner/photos";
import { api, ApiFailure, messageOf } from "@/lib/api";
import { percent, productTitle } from "@/lib/format";
import { useCurrency, useRecent, useSaved } from "@/lib/storage";
import { ALL_ITEMS, LimitForm, type Limits } from "./limit-form";
import { MarketResults } from "./market-results";
import { ProductEditor } from "./product-editor";

const STATUS = {
  identified: "Identified",
  ambiguous: "Not certain",
  unidentified: "Not identified",
};

export function ProductView({ id }: { id: string }) {
  const [currency] = useCurrency();
  const synthetic = useTestData();
  const { rename } = useRecent();
  const saved = useSaved();
  const [product, setProduct] = useState<ProductResponse | null>(null);
  const [market, setMarket] = useState<AnalyzeMarketResponse | null>(null);
  const [failure, setFailure] = useState<{ message: string; missing: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);

  const analyze = useCallback(
    async (details: ProductDetails, limits: Limits) => {
      setBusy(true);
      setError(null);
      try {
        setMarket(await api.analyze({ product_id: id, product: details, currency, ...limits }));
        const updated = await api.product(id);
        setProduct(updated);
        rename(id, productTitle(updated.identification.product));
        setEditing(false);
      } catch (cause) {
        setError(messageOf(cause));
      } finally {
        setBusy(false);
      }
    },
    [id, currency, rename],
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
        if (!known && certain) void analyze(loaded.identification.product, ALL_ITEMS);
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

  async function onIdentified({ identification_status, product: details }: ProductIdentification) {
    setMarket(null);
    setEditing(false);
    setError(null);
    try {
      setProduct(await api.product(id));
    } catch (cause) {
      setError(messageOf(cause));
      return;
    }
    if (identification_status === "identified") await analyze(details, ALL_ITEMS);
  }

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
  const limits = market ? { size: market.analysis.size, condition: market.analysis.condition } : ALL_ITEMS;
  const photosLeft = MAX_PHOTOS - product.photo_count;
  const needsAnswer = !market && status !== "identified";
  const title = productTitle(details);
  const facts = [details.color, details.category, identification.attributes.material].filter(Boolean).join(", ");

  return (
    <div className="grid grid-cols-1 gap-8">
      <header className="flex flex-col gap-6 rounded-3xl border border-line/60 bg-white p-4 shadow-card sm:flex-row sm:items-center sm:p-6">
        <ItemPhoto src={api.imageUrl(image_url)} alt="scanned photo" className="h-52 w-full sm:size-52 lg:h-56 lg:w-72" zoom />
        <div className="min-w-0">
          <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-tint px-3 py-1.5 text-sm font-semibold text-brand">
            <ScanLine size={16} aria-hidden />
            {synthetic && confidence !== null ? "Sample match" : STATUS[status]}
            {!synthetic && confidence !== null && ` · ${percent(confidence * 100)} confidence`}
            {confidence === null && status === "identified" && " by you"}
          </p>
          <h1 className="text-3xl break-words sm:text-4xl">{title}</h1>
          {facts && <p className="mt-2 text-lg text-muted first-letter:uppercase">{facts}</p>}
          {synthetic && <p className="mt-2 text-sm text-muted">Test mode uses sample matches and prices. It can’t recognize your item.</p>}
          {identification.evidence.length > 0 && (
            <div className="mt-3">
              <p className="font-medium">{product.photo_count > 1 ? "What the photos show" : "What the photo shows"}</p>
              <ul className="list-disc pl-5 text-muted">
                {identification.evidence.map((clue) => (
                  <li key={clue}>{clue}</li>
                ))}
              </ul>
            </div>
          )}
          {!needsAnswer && (
            <div className="mt-4 flex flex-wrap gap-2">
              <Button
                variant={isSaved ? "secondary" : "primary"}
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
              <Button variant="secondary" disabled={busy} onClick={() => analyze(details, limits)}>
                <RefreshCw size={18} className={busy ? "animate-spin" : undefined} aria-hidden />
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
              The photo was not enough to be sure, and prices for the wrong item would mislead you.
              {photosLeft > 0 && " The label often names the exact model."}
            </p>
          )}
          {photosLeft > 0 && (
            <>
              <AddTagPhoto productId={id} photosLeft={photosLeft} onIdentified={onIdentified} />
              <p className="my-4 font-medium">Or fill it in yourself</p>
            </>
          )}
          <ProductEditor
            identification={identification}
            busy={busy}
            onSubmit={(corrected) => analyze(corrected, ALL_ITEMS)}
            onCancel={needsAnswer ? undefined : () => setEditing(false)}
          />
        </section>
      )}

      {busy && <p role="status">Asking the marketplaces for listings and sales</p>}
      {market && (
        <div className="grid grid-cols-1 gap-6">
          <LimitForm
            key={`${limits.size}-${limits.condition}`}
            limits={limits}
            suggestedSize={identification.attributes.size}
            busy={busy}
            onApply={(next) => analyze(details, next)}
          />
          {market.analysis.currency !== currency && !busy && (
            <Notice
              title={`These prices are in ${market.analysis.currency}`}
              action={
                <Button variant="secondary" onClick={() => analyze(details, limits)}>
                  Show in {currency}
                </Button>
              }
            />
          )}
          <MarketResults key={market.analysis.currency} market={market} />
        </div>
      )}
    </div>
  );
}
