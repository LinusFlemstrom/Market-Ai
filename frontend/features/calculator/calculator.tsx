"use client";

import { ChartNoAxesCombined, RotateCcw, TrendingDown, TrendingUp } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { money, percent } from "@/lib/format";
import { amountError, calculateProfit, parseAmount } from "@/lib/profit";
import { useCurrency } from "@/lib/storage";

const FIELDS = [
  { name: "purchase", label: "Purchase price" },
  { name: "resale", label: "Resale price" },
  { name: "feePercent", label: "Platform fee" },
  { name: "shipping", label: "Shipping you pay" },
  { name: "other", label: "Other costs" },
] as const;

type Name = (typeof FIELDS)[number]["name"];

interface CalculatorProps {
  purchase?: number | null;
  resale?: number | null;
  shipping?: number | null;
  currency?: string;
}

export function useCalculator({ purchase, resale, shipping, currency: fixed }: CalculatorProps) {
  const [preferred] = useCurrency();
  const currency = fixed ?? preferred;
  const initial = {
    purchase: purchase?.toString() ?? "",
    resale: resale?.toString() ?? "",
    feePercent: "10",
    shipping: shipping?.toString() ?? "",
    other: "",
  };
  // Only store edits. A completed-sales lookup can update the defaults while someone edits a cost.
  const [edits, setEdits] = useState<Partial<Record<Name, string>>>({});
  const text = { ...initial, ...edits };

  const amount = (name: Name) => parseAmount(text[name]);
  const errorFor = (name: Name) => amountError(text[name], name === "feePercent");
  const valid = FIELDS.every(({ name }) => errorFor(name) === null);
  const ready = valid && amount("purchase")! > 0 && amount("resale")! > 0;
  const profit = ready
    ? calculateProfit({
        purchase: amount("purchase")!,
        resale: amount("resale")!,
        feePercent: amount("feePercent")!,
        shipping: amount("shipping")!,
        other: amount("other")!,
      })
    : null;

  return { currency, amount, errorFor, valid, profit, text, edits, setEdits };
}

export function CalculatorFields({ calculator }: { calculator: ReturnType<typeof useCalculator> }) {
  const { currency, text, errorFor, setEdits } = calculator;
  return (
    <div className="grid content-start gap-4 sm:grid-cols-2">
      <div className="flex items-center justify-between sm:col-span-2">
        <h3 className="text-lg font-semibold">Prices and costs</h3>
        <Button variant="quiet" className="text-sm" onClick={() => setEdits({})}>
          <RotateCcw size={15} aria-hidden />Reset
        </Button>
      </div>
      {FIELDS.map(({ name, label }) => (
        <Field
          key={name}
          className={name === "feePercent" ? "sm:col-span-2" : "min-w-0"}
          label={label}
          suffix={name === "feePercent" ? "%" : currency}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          value={text[name]}
          error={errorFor(name)}
          onChange={(event) => {
            const value = event.target.value;
            setEdits((previous) => ({ ...previous, [name]: value }));
          }}
        />
      ))}
    </div>
  );
}

export function Calculator(props: CalculatorProps) {
  const calculator = useCalculator(props);
  const { currency, amount, profit } = calculator;
  return (
    <div className="grid grid-cols-1 gap-6 rounded-3xl border border-line/60 bg-surface p-5 shadow-card md:grid-cols-2 md:p-8">
      <CalculatorFields calculator={calculator} />
      <div aria-live="polite" className="flex min-w-0 flex-col justify-center rounded-2xl bg-linear-to-br from-tint to-paper p-5 sm:p-7">
        {profit ? (
          <>
            <p className="flex items-center gap-2 font-semibold">
              {profit.net < 0 ? <TrendingDown size={20} aria-hidden /> : <TrendingUp size={20} aria-hidden />}
              {profit.net < 0 ? "Loss" : "Net profit"}
            </p>
            <p className={cn("tabular mt-2 text-4xl font-bold tracking-tight break-words", profit.net < 0 ? "text-danger" : "text-brand")}>
              {money(profit.net, currency)}
            </p>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-line" aria-hidden>
              <div
                className={cn("h-full rounded-full transition-[width]", profit.net < 0 ? "bg-danger" : "bg-brand")}
                style={{ width: `${100 * Math.abs(profit.net) / Math.max(profit.costs, amount("resale")!)}%` }}
              />
            </div>
            <dl className="mt-5 grid grid-cols-[1fr_minmax(0,auto)] gap-x-3 gap-y-2 break-words">
              <dt>Platform fee</dt>
              <dd className="tabular text-right">{money(profit.fee, currency)}</dd>
              <dt>All costs</dt>
              <dd className="tabular text-right">{money(profit.costs, currency)}</dd>
              <dt>Margin on the sale</dt>
              <dd className="tabular text-right">{percent(profit.margin)}</dd>
              <dt>Return on what you paid</dt>
              <dd className="tabular text-right">{percent(profit.roi)}</dd>
            </dl>
          </>
        ) : (
          <div className="mx-auto max-w-64 text-center">
            <span className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-white text-brand shadow-card">
              <ChartNoAxesCombined size={28} aria-hidden />
            </span>
            <h3 className="mb-2 text-xl font-bold tracking-tight">Your profit estimate</h3>
            <p className="text-muted">Enter your purchase and resale prices to see your net profit and margin.</p>
          </div>
        )}
      </div>
    </div>
  );
}
