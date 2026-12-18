import type { ReactNode } from "react";
import type { AnalyzeMarketResponse, ProviderStatus } from "@contracts/api";
import type { MarketAnalysis } from "@contracts/market";
import { Notice } from "@/components/ui/notice";
import { Calculator } from "@/features/calculator/calculator";
import { dateTime, money, percent, sourceName } from "@/lib/format";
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

function Headline({ analysis }: { analysis: MarketAnalysis }) {
  const { market_summary: summary, currency, data_quality: quality } = analysis;
  return (
    <div className="grid gap-8 border-b border-line pb-6 sm:grid-cols-2">
      <div>
        <p className="font-semibold">Typically sells for</p>
        <p className="tabular my-2 text-4xl font-bold tracking-tight text-sold sm:text-5xl">{money(summary.median_sold_price, currency)}</p>
        <p className="mt-1 text-muted">
          {quality.sold_sample_size > 0
            ? `Median of ${quality.sold_sample_size} completed sales in the last 4 months`
            : "No completed sales were found"}
        </p>
      </div>
      <Figures
        rows={[
          ["Lowest asking price", money(summary.lowest_listing, currency)],
          ["Median asking price", money(summary.median_listing, currency)],
          ["Average asking price", money(summary.average_listing, currency)],
          ["Highest asking price", money(summary.highest_listing, currency)],
        ]}
      />
    </div>
  );
}

function providerText(provider: ProviderStatus): string {
  if (provider.state === "ok") return "Answered";
  return provider.state === "not_configured" ? "Not connected" : (provider.detail ?? "Unavailable");
}

export function MarketResults({ market }: { market: AnalyzeMarketResponse }) {
  const { analysis, providers, notices } = market;
  const { demand, data_quality: quality, currency } = analysis;

  if (analysis.comparables.length === 0) {
    const answered = providers.some((provider) => provider.state === "ok");
    return (
      <Notice title={answered ? "No comparable listings were found" : "No marketplace could be asked"}>
        {answered ? (
          <p>Check the brand and model, or try a less specific model name.</p>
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
      {notices.map((notice) => (
        <Notice key={notice} tone="caution" title={notice} />
      ))}

      <section aria-label="Prices" className="rounded-md bg-surface p-5 sm:p-6">
        <Headline analysis={analysis} />
        <div className="pt-6">
          <PriceRail analysis={analysis} />
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Section title="Demand">
          <Figures
            rows={[
              ["Demand", LEVELS[demand.level]],
              ["Trend", TRENDS[demand.trend]],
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

      <section aria-labelledby="profit">
        <h2 id="profit" className="mb-4">
          Would you make a profit?
        </h2>
        <Calculator
          key={`${currency}-${analysis.market_summary.median_sold_price}`}
          currency={currency}
          resale={analysis.market_summary.median_sold_price}
        />
      </section>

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
        {analysis.sources.includes("tradera") && (
          <p className="mt-4 text-sm text-muted">Sale prices come from Tradera.</p>
        )}
      </Section>
    </div>
  );
}
