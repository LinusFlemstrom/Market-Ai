import { ArrowDown, ArrowUp, Minus, RefreshCw, Trash2 } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ItemPhoto } from "@/components/ui/item-photo";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { dateTime, money, percent, productTitle, shortDate } from "@/lib/format";
import { askingChange, coverage, MAX_COMPARE, soldChange, type PriceChange, type Row } from "./saved-logic";

export const LEVELS = { high: "High", moderate: "Moderate", low: "Low", unknown: "Insufficient data" };
export const TRENDS = { increasing: "Rising", stable: "Stable", decreasing: "Falling", unknown: "Insufficient data" };
export const RELIABILITY = { high: "High", medium: "Medium", low: "Low", insufficient_data: "Too few sales" };

interface ChangeTextProps {
  change: PriceChange | null;
  /** The price when the product was saved. */
  then: number | null;
  savedCurrency: string;
  nowCurrency: string;
}

function ChangeText({ change, then, savedCurrency, nowCurrency }: ChangeTextProps) {
  if (!change) {
    return (
      <span className="text-muted">
        {then !== null && savedCurrency !== nowCurrency
          ? `Saved in ${savedCurrency}. Update prices to see the change.`
          : "Change since saving: No data"}
      </span>
    );
  }
  if (change.direction === "same") {
    return (
      <span className="inline-flex items-center gap-1">
        <Minus size={16} aria-hidden />
        No change since saving
      </span>
    );
  }
  const up = change.direction === "up";
  // A share that would read 0% says nothing next to the amount.
  const share =
    change.percent === null || Math.abs(change.percent) < 0.05
      ? ""
      : ` (${up ? "+" : "−"}${percent(Math.abs(change.percent))})`;
  return (
    <span className="tabular inline-flex items-center gap-1 font-medium">
      {up ? <ArrowUp size={16} aria-hidden /> : <ArrowDown size={16} aria-hidden />}
      {up ? "Up" : "Down"} {money(Math.abs(change.amount), change.currency)}
      {share} since saving
    </span>
  );
}

function Figure({ label, swatch, value, children }: { label: string; swatch?: string; value: string; children?: ReactNode }) {
  return (
    <div>
      <dt className="flex items-center gap-2 text-sm text-muted">
        {swatch && <span className={cn("inline-block size-3 shrink-0 rounded-sm", swatch)} aria-hidden />}
        {label}
      </dt>
      <dd>
        <span className="tabular text-xl font-semibold">{value}</span>
        {children && <span className="block text-sm">{children}</span>}
      </dd>
    </div>
  );
}

interface SavedCardProps {
  row: Row;
  busy: boolean;
  locked: boolean;
  updateError: string | null;
  compared: boolean;
  compareFull: boolean;
  onUpdate: () => void;
  onRetry: () => void;
  onRemove: () => void;
  onCompare: () => void;
}

export function SavedCard({
  row,
  busy,
  locked,
  updateError,
  compared,
  compareFull,
  onUpdate,
  onRetry,
  onRemove,
  onCompare,
}: SavedCardProps) {
  const { item, state } = row;
  const ready = state.status === "ready" ? state : null;
  const analysis = ready?.market?.analysis ?? null;
  const image = ready?.product.image_url ?? null;
  const title = ready ? productTitle(ready.product.identification.product) : item.title;
  const canUpdate = state.status === "ready";

  return (
    <li className="grid grid-cols-1 gap-4 rounded-md bg-surface p-4 sm:p-5">
      <div className="flex items-center gap-4">
        {state.status === "loading" ? (
          <div className="size-24 shrink-0 animate-pulse rounded-md bg-paper sm:size-32" aria-hidden />
        ) : (
          <ItemPhoto src={api.imageUrl(image)} alt={`scan of ${title}`} className="size-24 sm:size-32" zoom />
        )}
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-semibold break-words">
            <Link
              id={`saved-title-${item.id}`}
              href={`/product/${encodeURIComponent(item.id)}`}
              className="underline-offset-4 hover:text-brand hover:underline sm:text-xl"
            >
              {title}
            </Link>
          </h3>
          <p className="text-sm text-muted">
            Saved {shortDate(item.at)}
            {analysis && ` · Prices checked ${dateTime(analysis.analysis_timestamp)}`}
            {analysis && (analysis.size !== null || analysis.condition !== null) && ` · ${coverage(analysis)}`}
          </p>
        </div>
      </div>

      {state.status === "loading" && <p className="text-muted">Loading prices</p>}
      {state.status === "missing" && (
        <p>The server no longer has this product, so its prices cannot be shown. You can remove it.</p>
      )}
      {state.status === "error" && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-danger">The prices could not be loaded. {state.message}</p>
          <Button variant="secondary" disabled={locked} onClick={onRetry}>
            Try again<span className="sr-only"> loading prices for {title}</span>
          </Button>
        </div>
      )}
      {ready && !analysis && <p>There are no prices for this product yet. Update prices to check the marketplaces.</p>}
      {analysis && (
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Figure label="Median sold price" swatch="bg-sold" value={money(analysis.market_summary.median_sold_price, analysis.currency)}>
            <ChangeText change={soldChange(row)} then={item.soldThen} savedCurrency={item.currency} nowCurrency={analysis.currency} />
          </Figure>
          <Figure label="Median asking price" swatch="bg-asking" value={money(analysis.market_summary.median_listing, analysis.currency)}>
            <ChangeText change={askingChange(row)} then={item.askingThen} savedCurrency={item.currency} nowCurrency={analysis.currency} />
          </Figure>
          <Figure label="Demand" value={LEVELS[analysis.demand.level]}>
            <span className="text-muted">Trend: {TRENDS[analysis.demand.trend]}</span>
          </Figure>
        </dl>
      )}

      {busy && <p className="text-muted">Updating prices</p>}
      {updateError && (
        <p role="alert" className="text-danger">
          The prices could not be updated. {updateError}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {canUpdate && (
          <Button
            variant="secondary"
            aria-disabled={busy || locked}
            onClick={() => {
              if (!busy && !locked) onUpdate();
            }}
            className="aria-disabled:pointer-events-none aria-disabled:opacity-50"
          >
            <RefreshCw size={18} className={busy ? "animate-spin" : undefined} aria-hidden />
            Update prices<span className="sr-only"> for {title}</span>
          </Button>
        )}
        {/* A product that turns out to be gone keeps a ticked box, so it can leave the comparison. */}
        {(state.status !== "missing" || compared) && (
          <label
            className={cn(
              "inline-flex min-h-11 items-center gap-2 rounded-md border border-line px-4 hover:border-ink",
              !compared && compareFull && "opacity-50",
            )}
          >
            <input
              type="checkbox"
              checked={compared}
              disabled={!compared && compareFull}
              onChange={onCompare}
              className="size-4"
            />
            Compare<span className="sr-only"> {title}</span>
            {!compared && compareFull && <span className="sr-only"> (at most {MAX_COMPARE} at a time)</span>}
          </label>
        )}
        <Button variant="quiet" disabled={busy || locked} onClick={onRemove}>
          <Trash2 size={18} aria-hidden />
          Remove<span className="sr-only"> {title}</span>
        </Button>
      </div>
    </li>
  );
}
