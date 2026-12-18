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

const CURRENCY_SIGNS = /\s|kr\.?|:-|sek|eur|usd|gbp|nok|dkk|[€$£]/gi;

/** Reads what people type, such as "1 200", "1,200", "1200,50" or "1200 kr". Null when it is not a price. */
export function parseAmount(text: string): number | null {
  const typed = text.replace(CURRENCY_SIGNS, "");
  if (typed === "") return 0;
  // Prices never have three decimals, so a separator before exactly three digits groups thousands.
  const plain = typed.replace(/[.,](?=\d{3}(?:\D|$))/g, "").replace(",", ".");
  return /^\d+(\.\d{1,2})?$/.test(plain) ? Number(plain) : null;
}

/** What is wrong with a typed amount, in words for the person who typed it. Null when nothing is. */
export function amountError(text: string, isPercent = false): string | null {
  const value = parseAmount(text);
  if (value === null) return `Write a number, for example ${isPercent ? 10 : 250}.`;
  return isPercent && value > 100 ? "A fee cannot be over 100%." : null;
}
