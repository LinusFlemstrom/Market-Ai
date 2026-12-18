"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { MarketAnalysis } from "@contracts/market";
import { money, monthName } from "@/lib/format";

export function PriceHistory({ analysis }: { analysis: MarketAnalysis }) {
  const { price_history: history, currency } = analysis;
  if (history.length < 2) {
    return <p className="text-muted">There are not enough completed sales to show how the price has moved.</p>;
  }
  return (
    <div>
      <div aria-hidden className="h-60">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={history} margin={{ top: 12, right: 16, bottom: 0, left: 0 }} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="var(--color-line)" />
            <XAxis
              dataKey="date"
              tickFormatter={monthName}
              tickLine={false}
              axisLine={{ stroke: "var(--color-line)" }}
              tick={{ fill: "var(--color-muted)", fontSize: 14 }}
              padding={{ left: 16, right: 16 }}
            />
            <YAxis
              width={76}
              tickLine={false}
              axisLine={false}
              domain={["auto", "auto"]}
              tick={{ fill: "var(--color-muted)", fontSize: 14 }}
              tickFormatter={(value: number) => money(value, currency)}
            />
            <Tooltip
              cursor={{ stroke: "var(--color-muted)" }}
              content={({ active, payload }) => {
                const point = payload?.[0]?.payload as (typeof history)[number] | undefined;
                if (!active || !point) return null;
                return (
                  <div className="rounded-md bg-ink px-3 py-2 text-sm text-white">
                    <p className="tabular text-base font-semibold">{money(point.median_sold_price, currency)}</p>
                    <p>
                      {monthName(point.date)}, {point.sample_size} sold
                    </p>
                  </div>
                );
              }}
            />
            <Line
              dataKey="median_sold_price"
              stroke="var(--color-sold)"
              strokeWidth={2}
              dot={{ r: 4, fill: "var(--color-sold)", stroke: "var(--color-surface)", strokeWidth: 2 }}
              activeDot={{ r: 6 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-3">
        <summary className="text-sm text-muted underline underline-offset-4">Show as a table</summary>
        <table className="tabular mt-3 w-full max-w-sm text-left">
          <thead className="text-sm text-muted">
            <tr>
              <th className="font-medium">Month</th>
              <th className="text-right font-medium">Median sold</th>
              <th className="text-right font-medium">Sales</th>
            </tr>
          </thead>
          <tbody>
            {history.map((point) => (
              <tr key={point.date} className="border-t border-line">
                <td className="py-1.5">{monthName(point.date)}</td>
                <td className="text-right">{money(point.median_sold_price, currency)}</td>
                <td className="text-right">{point.sample_size}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
