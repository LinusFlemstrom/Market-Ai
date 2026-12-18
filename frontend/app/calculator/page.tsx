import type { Metadata } from "next";
import { Calculator } from "@/features/calculator/calculator";

export const metadata: Metadata = { title: "Profit calculator" };

export default function CalculatorPage() {
  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-4xl">Profit calculator</h1>
      <p className="mt-3 mb-8 text-lg text-muted">See what is left after fees, shipping and other costs.</p>
      <Calculator />
    </div>
  );
}
