import type { ComparableListing, MarketAnalysis } from "@contracts/market";
import { Field } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import {
  dealErrors,
  highestPrice,
  judgeDeal,
  middleHalf,
  MIN_SALES,
  pastSales,
  profitFrom,
  readDeal,
  type Costs,
  type DealText,
  type Verdict,
} from "@/lib/deal";
import { money } from "@/lib/format";

const ANSWER: Record<Verdict, string> = { buy: "Buy it", close: "It is close", leave: "Leave it" };

interface DealCheckProps {
  analysis: MarketAnalysis;
  text: DealText;
  onChange: (text: DealText) => void;
}

/** What the item sells for, and whether the price in front of you is a good one. */
export function DealCheck({ analysis, text, onChange }: DealCheckProps) {
  const { currency, market_summary: summary, data_quality: quality } = analysis;
  const typical = summary.median_sold_price;
  const sold = quality.sold_sample_size;
  const { counted, agrees } = pastSales(analysis);
  const range = middleHalf(counted);
  const errors = dealErrors(text);
  const input = readDeal(text);

  const field = (name: keyof DealText, label: string) => (
    <Field
      label={label}
      suffix={name === "feePercent" ? "%" : currency}
      inputMode="decimal"
      autoComplete="off"
      placeholder={name === "price" ? undefined : "0"}
      value={text[name]}
      error={errors[name]}
      onChange={(event) => onChange({ ...text, [name]: event.target.value })}
    />
  );

  return (
    <section
      aria-labelledby="deal"
      className="grid grid-cols-1 gap-8 rounded-md bg-surface p-5 sm:p-6 lg:grid-cols-2"
    >
      <div>
        <p>Typically sells for</p>
        <p className="tabular text-5xl font-bold tracking-tight">{money(typical, currency)}</p>
        <p className="mt-1 text-muted">
          {sold > 0
            ? `Median of ${sold} completed ${sold === 1 ? "sale" : "sales"} in the last 4 months.`
            : "No completed sales were found."}
          {range && ` Half of them went for ${money(range[0], currency)} to ${money(range[1], currency)}.`}
        </p>
        {typical !== null && (
          <div className="mt-6 grid max-w-sm gap-4">
            {field("price", "What can you buy it for?")}
            <details>
              <summary className="min-h-11 content-center text-muted underline underline-offset-4">
                Fee, shipping and the profit you want
              </summary>
              <div className="mt-2 grid grid-cols-2 items-end gap-4">
                {field("feePercent", "Selling fee")}
                {field("shipping", "Shipping you pay")}
                {field("other", "Other costs")}
                {field("wanted", "Profit you want")}
              </div>
            </details>
          </div>
        )}
      </div>

      <div aria-live="polite" className="flex flex-col justify-center rounded-md bg-paper p-5 sm:p-6">
        <h2 id="deal">Buy or leave it?</h2>
        {typical === null ? (
          <p className="mt-2 text-muted">
            This needs completed sales, and none were found. Asking prices only show what sellers hope for.
          </p>
        ) : !input ? (
          <p className="mt-2 text-muted">Correct the marked amounts to see the answer.</p>
        ) : input.price === null ? (
          <p className="mt-2 text-muted">
            Fill in the price in front of you. The answer comes from what buyers have paid, not from asking prices.
          </p>
        ) : (
          <Answer
            currency={currency}
            typical={typical}
            sales={counted}
            agrees={agrees}
            price={input.price}
            wanted={input.wanted}
            costs={input.costs}
          />
        )}
      </div>
    </section>
  );
}

interface AnswerProps {
  currency: string;
  typical: number;
  sales: ComparableListing[];
  agrees: boolean;
  price: number;
  wanted: number;
  costs: Costs;
}

function Answer({ currency, typical, sales, agrees, price, wanted, costs }: AnswerProps) {
  const deal = judgeDeal(sales, typical, price, costs, wanted);
  const limit = highestPrice(typical, costs, wanted);
  return (
    <>
      <p className={cn("mt-1 font-bold tracking-tight", deal.verdict ? "text-4xl" : "text-2xl")}>
        {deal.verdict ? ANSWER[deal.verdict] : "Too few sales for an answer"}
      </p>
      <p className="mt-2">
        {deal.profitable} of {deal.total} past {deal.total === 1 ? "sale" : "sales"} would have made a profit.
      </p>
      <div aria-hidden className="mt-3 flex flex-wrap gap-1.5">
        {sales.map((sale) => (
          <span
            key={`${sale.source}-${sale.listing_id}`}
            className={cn(
              "size-3 rounded-full border-2 border-sold",
              profitFrom(sale.price, price, costs) > 0 && "bg-sold",
            )}
          />
        ))}
      </div>
      <dl className="tabular mt-5 grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 border-t border-line pt-4">
        <dt>{deal.typicalProfit < 0 ? "Loss at the typical price" : "Profit at the typical price"}</dt>
        <dd className={cn("text-right font-semibold", deal.typicalProfit < 0 && "text-danger")}>
          {money(Math.abs(deal.typicalProfit), currency)}
        </dd>
        <dt>
          {wanted > 0 ? `Most you can pay to earn ${money(wanted, currency)}` : "Most you can pay without a loss"}
        </dt>
        <dd className="text-right font-semibold">{limit === null ? "No price works" : money(limit, currency)}</dd>
        <dt>You break even if it sells for</dt>
        <dd className="text-right font-semibold">
          {Number.isFinite(deal.breakEven) ? money(deal.breakEven, currency) : "No price"}
        </dd>
      </dl>
      <p className="mt-4 text-sm text-muted">
        After a {costs.feePercent}% selling fee. Based on past sales, and the next one can differ.
        {deal.total < MIN_SALES && ` An answer needs at least ${MIN_SALES} sales.`}
        {!agrees && " Sales with extreme prices are counted too."}
      </p>
    </>
  );
}
