"use client";

import { useState } from "react";
import { Field } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { money, percent } from "@/lib/format";
import { calculateProfit, parseAmount } from "@/lib/profit";
import { useCurrency } from "@/lib/storage";

const FIELDS = [
  { name: "purchase", label: "Purchase price" },
  { name: "resale", label: "Resale price" },
  { name: "feePercent", label: "Platform fee" },
  { name: "shipping", label: "Shipping you pay" },
  { name: "other", label: "Other costs" },
] as const;

type Name = (typeof FIELDS)[number]["name"];

export function Calculator({ resale, currency: fixed }: { resale?: number | null; currency?: string }) {
  const [preferred] = useCurrency();
  const currency = fixed ?? preferred;
  const [text, setText] = useState<Record<Name, string>>({
    purchase: "",
    resale: resale ? String(Math.round(resale)) : "",
    feePercent: "10",
    shipping: "",
    other: "",
  });

  const amount = (name: Name) => parseAmount(text[name]);
  const errorFor = (name: Name) => {
    const value = amount(name);
    if (value === null) return "Write a number, for example 250.";
    return name === "feePercent" && value > 100 ? "A fee cannot be over 100%." : null;
  };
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

  return (
    <div className="grid grid-cols-1 gap-6 rounded-md bg-surface p-5 sm:grid-cols-2 sm:p-6">
      <div className="grid content-start gap-4">
        {FIELDS.map(({ name, label }) => (
          <Field
            key={name}
            label={label}
            suffix={name === "feePercent" ? "%" : currency}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            value={text[name]}
            error={errorFor(name)}
            onChange={(event) => setText({ ...text, [name]: event.target.value })}
          />
        ))}
      </div>
      <div aria-live="polite" className="flex flex-col justify-center rounded-md bg-paper p-5 sm:p-6">
        {profit ? (
          <>
            <p>{profit.net < 0 ? "Loss" : "Net profit"}</p>
            <p className={cn("tabular text-4xl font-bold", profit.net < 0 && "text-danger")}>
              {money(profit.net, currency)}
            </p>
            <dl className="mt-5 grid grid-cols-[1fr_auto] gap-y-2 border-t border-line pt-4">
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
          <p className="text-muted">Fill in a purchase price and a resale price to see the profit.</p>
        )}
      </div>
    </div>
  );
}
