import type { MarketAnalysis } from "@contracts/market";
import { cn } from "@/lib/cn";
import { money, sourceName } from "@/lib/format";
import { layoutRail, positionOn, type RailMark } from "@/lib/rail";

const STEP = 15;

function Marks({ marks, currency, above }: { marks: RailMark[]; currency: string; above: boolean }) {
  return marks.map(({ listing, left, level }) => (
    <a
      key={`${listing.source}-${listing.listing_id}`}
      href={listing.url}
      target="_blank"
      rel="noreferrer"
      aria-label={`${above ? "Asking" : "Sold for"} ${money(listing.price, currency)}, ${listing.title}, ${sourceName(listing.source)}`}
      className="group absolute -ml-2 flex size-4 items-center justify-center hover:z-10 focus-visible:z-10"
      style={{ left: `${left}%`, [above ? "bottom" : "top"]: 6 + level * STEP }}
    >
      <span
        className={cn(
          "size-3 rounded-full border-2 transition-transform group-hover:scale-150",
          above ? "border-asking" : "border-sold",
          listing.product_match === "exact" ? (above ? "bg-asking" : "bg-sold") : "bg-surface",
        )}
      />
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute hidden w-56 rounded-md bg-ink p-3 text-sm text-white group-hover:block group-focus-visible:block",
          above ? "bottom-5" : "top-5",
          left > 60 ? "right-0" : left < 40 ? "left-0" : "left-1/2 -translate-x-1/2",
        )}
      >
        <span className="tabular block text-base font-semibold">{money(listing.price, currency)}</span>
        <span className="block">{listing.title}</span>
        <span className="mt-1 block opacity-80">{sourceName(listing.source)}</span>
      </span>
    </a>
  ));
}

function Median({ left, label, above }: { left: number; label: string; above: boolean }) {
  return (
    <div
      className="pointer-events-none absolute inset-y-0 border-l-[1.5px] border-dashed border-muted"
      style={{ left: `${left}%` }}
    >
      <span
        className={cn(
          "absolute bg-surface px-1 text-sm font-medium whitespace-nowrap",
          above ? "top-0" : "bottom-0",
          left > 60 ? "right-1" : "left-1",
        )}
      >
        {label}
      </span>
    </div>
  );
}

/** Every listing on one price scale: asking prices above the rail, completed sales below it. */
export function PriceRail({ analysis }: { analysis: MarketAnalysis }) {
  const rail = layoutRail(analysis);
  if (!rail) return null;
  const { currency, market_summary: summary } = analysis;
  const height = (marks: RailMark[]) => Math.max(...marks.map((mark) => mark.level), 1) * STEP + 64;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((share) => rail.min + (rail.max - rail.min) * share);

  return (
    <figure>
      <figcaption className="mb-4 flex flex-wrap gap-x-6 gap-y-1 text-sm">
        <span className="flex items-center gap-2">
          <span aria-hidden className="size-3 rounded-full bg-asking" />
          Asking prices, for sale now
        </span>
        <span className="flex items-center gap-2">
          <span aria-hidden className="size-3 rounded-full bg-sold" />
          Completed sales
        </span>
        <span className="flex items-center gap-2 text-muted">
          <span aria-hidden className="size-3 rounded-full border-2 border-muted" />
          Hollow: similar item
        </span>
      </figcaption>
      <div className="mx-2">
        <div className="relative" style={{ height: height(rail.active) }}>
          {summary.median_listing !== null && rail.active.length > 0 && (
            <Median
              above
              left={positionOn(rail, summary.median_listing)}
              label={`Median asking ${money(summary.median_listing, currency)}`}
            />
          )}
          <Marks marks={rail.active} currency={currency} above />
        </div>
        <div className="h-0.5 rounded-full bg-ink" />
        <div className="relative" style={{ height: height(rail.sold) }}>
          {summary.median_sold_price !== null && rail.sold.length > 0 && (
            <Median
              above={false}
              left={positionOn(rail, summary.median_sold_price)}
              label={`Median sold ${money(summary.median_sold_price, currency)}`}
            />
          )}
          {rail.sold.length === 0 && <p className="pt-4 text-sm text-muted">No completed sales found.</p>}
          <Marks marks={rail.sold} currency={currency} above={false} />
        </div>
        <div aria-hidden className="tabular flex justify-between border-t border-line pt-2 text-sm text-muted">
          {ticks.map((tick, index) => (
            <span key={tick} className={cn(index % 2 === 1 && "max-sm:hidden")}>
              {money(tick, currency)}
            </span>
          ))}
        </div>
      </div>
      {rail.hidden > 0 && (
        <p className="mt-3 text-sm text-muted">
          {rail.hidden} more {rail.hidden === 1 ? "listing is" : "listings are"} only in the table below.
        </p>
      )}
    </figure>
  );
}
