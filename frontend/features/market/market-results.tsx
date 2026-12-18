"use client";

import { useState, type ReactNode } from "react";
import type { AnalyzeMarketResponse, ProviderStatus } from "@contracts/api";
import { Notice } from "@/components/ui/notice";
import { ListingViewer } from "@/features/listings/listing-navigation";
import { readDeal, type DealText } from "@/lib/deal";
import { dateTime, money, percent, sourceName } from "@/lib/format";
import { DealCheck } from "./deal-check";
import { ListingsTable } from "./listings-table";
import { PriceHistory } from "./price-history";
import { PriceRail } from "./price-rail";

const LEVELS = { high: "High", moderate: "Moderate", low: "Low", unknown: "Insufficient data" };
const TRENDS = { increasing: "Rising", stable: "Stable", decreasing: "Falling", unknown: "Insufficient data" };
const BASIS = {
  exact: "Exact matches only",
  exact_and_approximate: "Exact matches and similar items",
  approximate: "Similar items only",
  none: "No listings",
};

const EMPTY_DEAL: DealText = { price: "", wanted: "", feePercent: "10", shipping: "", other: "" };
const LIST = new Intl.ListFormat("en-GB", { type: "conjunction" });

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-md bg-surface p-5 sm:p-6">
      <h2 className="mb-5">{title}</h2>
      {children}
    </section>
  );
}

function Figures({ rows }: { rows: [label: string, value: string][] }) {
  return (
    <dl className="divide-y divide-line">
      {rows.map(([label, value]) => (
        <div key={label} className="flex items-baseline justify-between gap-4 py-2">
          <dt>{label}</dt>
          <dd className="tabular text-right font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function providerText(provider: ProviderStatus): string {
  if (provider.state === "ok") return "Answered";
  return provider.state === "not_configured" ? "Not connected" : (provider.detail ?? "Unavailable");
}

export function MarketResults({ market }: { market: AnalyzeMarketResponse }) {
  const { analysis, providers, notices } = market;
  // Every marketplace behind the figures is named, as Tradera's licence requires for its prices.
  const marketplaces = analysis.sources.filter((source) => source !== "synthetic").map(sourceName);
  const { demand, data_quality: quality, market_summary: summary, currency } = analysis;
  const [deal, setDeal] = useState<DealText>(EMPTY_DEAL);

  if (analysis.comparables.length === 0) {
    const answered = providers.some((provider) => provider.state === "ok");
    const limited = analysis.size !== null || analysis.condition !== null;
    return (
      <Notice
        title={
          !answered
            ? "No marketplace could be asked"
            : limited
              ? "Nothing was found in this size or condition"
              : "No comparable listings were found"
        }
      >
        {answered ? (
          <p>
            {limited
              ? "Show all sizes and conditions to see the other listings."
              : "Check the brand and model, or try a less specific model name."}
          </p>
        ) : (
          <ul>
            {providers.map((provider) => (
              <li key={provider.name}>
                {sourceName(provider.name)}: {providerText(provider)}
              </li>
            ))}
          </ul>
        )}
      </Notice>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6">
      <ListingViewer listings={analysis.comparables} backLabel="Back to report" />
      {notices.map((notice) => (
        <Notice key={notice} tone="caution" title={notice} />
      ))}

      <DealCheck analysis={analysis} text={deal} onChange={setDeal} />

      <Section title="Every price we found">
        <PriceRail analysis={analysis} price={readDeal(deal)?.price ?? null} />
        <div className="mt-6 grid grid-cols-1 gap-x-12 border-t border-line pt-4 sm:grid-cols-2">
          <Figures
            rows={[
              ["Lowest asking price", money(summary.lowest_listing, currency)],
              ["Highest asking price", money(summary.highest_listing, currency)],
            ]}
          />
          <Figures
            rows={[
              ["Median asking price", money(summary.median_listing, currency)],
              ["Average asking price", money(summary.average_listing, currency)],
            ]}
          />
        </div>
      </Section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Section title="Demand">
          <Figures
            rows={[
              ["Demand", LEVELS[demand.level]],
              ["Number of sales", TRENDS[demand.trend]],
              ["Share of listings that sell", percent(demand.sell_through_rate && demand.sell_through_rate * 100)],
              ["Sales per week", demand.sales_velocity?.toLocaleString("en-GB") ?? "No data"],
            ]}
          />
          <p className="mt-4 text-sm text-muted">
            {demand.confidence === "insufficient_data"
              ? "Demand needs at least 5 completed sales in the last 90 days."
              : `Calculated from completed sales in the last 90 days. Confidence: ${demand.confidence}.`}
          </p>
        </Section>
        <Section title="Sale price over time">
          <PriceHistory analysis={analysis} />
        </Section>
      </div>

      <Section title="The listings behind these numbers">
        <ListingsTable listings={analysis.comparables} />
      </Section>

      <Section title="About this data">
        <Figures
          rows={[
            ["Figures based on", BASIS[quality.statistics_basis]],
            ["Asking prices used", String(quality.active_sample_size)],
            ["Completed sales used", String(quality.sold_sample_size)],
            ["Extreme prices left out", String(quality.outliers_excluded)],
            ["Checked", dateTime(analysis.analysis_timestamp)],
            ...providers.map((provider): [string, string] => [sourceName(provider.name), providerText(provider)]),
          ]}
        />
        {marketplaces.length > 0 && (
          <p className="mt-4 text-sm text-muted">Prices come from {LIST.format(marketplaces)}.</p>
        )}
      </Section>
    </div>
  );
}
