import Link from "next/link";
import type { MarketAnalysis } from "@contracts/market";
import { money } from "@/lib/format";
import { LEVELS, RELIABILITY, TRENDS } from "./saved-card";
import { marketOf, type Row } from "./saved-logic";

const ROWS: [label: string, value: (analysis: MarketAnalysis) => string][] = [
  ["Median sold price", (a) => money(a.market_summary.median_sold_price, a.currency)],
  ["Median asking price", (a) => money(a.market_summary.median_listing, a.currency)],
  ["Lowest asking price", (a) => money(a.market_summary.lowest_listing, a.currency)],
  ["Demand", (a) => LEVELS[a.demand.level]],
  ["Trend", (a) => TRENDS[a.demand.trend]],
  ["Completed sales", (a) => String(a.data_quality.sold_sample_size)],
  ["How reliable the demand figure is", (a) => RELIABILITY[a.demand.confidence]],
];

export function CompareTable({ rows }: { rows: Row[] }) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Comparison">
      <table className="w-full min-w-[36rem] text-left">
        <caption className="sr-only">Saved products side by side</caption>
        <thead>
          <tr className="border-b border-line align-bottom">
            <td className="py-2 pr-4" />
            {rows.map((row) => (
              <th key={row.item.id} scope="col" className="py-2 pr-4 font-semibold">
                <Link href={`/product/${encodeURIComponent(row.item.id)}`} className="underline underline-offset-4 hover:decoration-2">
                  {row.item.title}
                </Link>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map(([label, value]) => (
            <tr key={label} className="border-b border-line">
              <th scope="row" className="py-2 pr-4 font-normal text-muted">
                {label}
              </th>
              {rows.map((row) => {
                const analysis = marketOf(row)?.analysis;
                return (
                  <td key={row.item.id} className="tabular py-2 pr-4 font-semibold">
                    {analysis ? value(analysis) : "No data"}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
