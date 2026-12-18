export interface ProfitInput {
  purchase: number;
  resale: number;
  feePercent: number;
  shipping: number;
  other: number;
}

export interface Profit {
  fee: number;
  costs: number;
  net: number;
  /** Net profit as a share of the resale price. */
  margin: number | null;
  /** Net profit as a share of what you paid: purchase, shipping and other costs. */
  roi: number | null;
}

export function calculateProfit({ purchase, resale, feePercent, shipping, other }: ProfitInput): Profit {
  const fee = (resale * feePercent) / 100;
  const invested = purchase + shipping + other;
  const net = resale - fee - invested;
  return {
    fee,
    costs: invested + fee,
    net,
    margin: resale > 0 ? (net / resale) * 100 : null,
    roi: invested > 0 ? (net / invested) * 100 : null,
  };
}

/** Reads what people type, such as "1 200", "1200,50" or "1200 kr". Null when it is not a price. */
export function parseAmount(text: string): number | null {
  const cleaned = text.replace(/\s|kr|sek/gi, "").replace(",", ".");
  if (cleaned === "") return 0;
  return /^\d+(\.\d+)?$/.test(cleaned) ? Number(cleaned) : null;
}
