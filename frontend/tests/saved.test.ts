import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  askingChange,
  coverage,
  limitsOf,
  MAX_COMPARE,
  priceChange,
  progressText,
  runInOrder,
  soldChange,
  sortRows,
  toggleCompare,
  type Progress,
  type Row,
} from "@/features/saved/saved-logic";
import * as schemas from "@/lib/schemas";
import type { SavedProduct } from "@/lib/storage";

const example = (name: string) =>
  JSON.parse(readFileSync(path.resolve(__dirname, `../../shared/examples/${name}.json`), "utf8"));
const market = schemas.marketResponse.parse(example("market"));
const product = schemas.productResponse.parse(example("product"));

function row(
  id: string,
  at: string,
  then: { sold?: number | null; asking?: number | null; currency?: string },
  now: { sold: number | null; asking?: number | null; currency?: string } | null,
): Row {
  const item: SavedProduct = {
    id,
    title: id,
    at,
    currency: then.currency ?? "SEK",
    soldThen: then.sold ?? null,
    askingThen: then.asking ?? null,
  };
  if (now === null) return { item, state: { status: "ready", product, market: null } };
  const analysis = {
    ...market.analysis,
    currency: now.currency ?? "SEK",
    market_summary: { ...market.analysis.market_summary, median_sold_price: now.sold, median_listing: now.asking ?? null },
  };
  return { item, state: { status: "ready", product, market: { ...market, analysis } } };
}

describe("price change since saving", () => {
  it("shows a rise as an amount and a percentage", () => {
    expect(priceChange(1100, "SEK", 1000, "SEK")).toEqual({ amount: 100, percent: 10, direction: "up", currency: "SEK" });
  });

  it("shows a fall", () => {
    expect(priceChange(750, "SEK", 1000, "SEK")).toEqual({ amount: -250, percent: -25, direction: "down", currency: "SEK" });
  });

  it("shows no change as zero, not as missing", () => {
    expect(priceChange(1000, "SEK", 1000, "SEK")).toEqual({ amount: 0, percent: 0, direction: "same", currency: "SEK" });
  });

  it("shows nothing when a price is missing", () => {
    expect(priceChange(null, "SEK", 1000, "SEK")).toBeNull();
    expect(priceChange(1000, "SEK", null, "SEK")).toBeNull();
    expect(priceChange(null, "SEK", null, "SEK")).toBeNull();
  });

  it("never compares different currencies", () => {
    expect(priceChange(100, "EUR", 1000, "SEK")).toBeNull();
  });

  it("gives no percentage when the old price was zero", () => {
    expect(priceChange(50, "SEK", 0, "SEK")).toEqual({ amount: 50, percent: null, direction: "up", currency: "SEK" });
  });

  it("compares whole units, as the prices are shown", () => {
    expect(priceChange(1000.4, "SEK", 1000.2, "SEK")?.direction).toBe("same");
    expect(priceChange(999.6, "SEK", 1000.4, "SEK")).toEqual({ amount: 0, percent: 0, direction: "same", currency: "SEK" });
    expect(priceChange(1000.6, "SEK", 1000.4, "SEK")?.amount).toBe(1);
  });

  it("shows nothing when today's prices are in another currency than the saved ones", () => {
    const item = row("a", "2026-12-01", { sold: 1000, asking: 2000 }, { sold: 90, asking: 180, currency: "EUR" });
    expect(soldChange(item)).toBeNull();
    expect(askingChange(item)).toBeNull();
  });

  it("shows the sold change even when no asking price was saved", () => {
    const item = row("a", "2026-12-01", { sold: 1000, asking: null }, { sold: 1200, asking: 1500 });
    expect(soldChange(item)?.amount).toBe(200);
    expect(askingChange(item)).toBeNull();
  });

  it("keeps sold prices and asking prices apart", () => {
    const item = row("a", "2026-12-01", { sold: 1000, asking: 2000 }, { sold: 1100, asking: 1800 });
    expect(soldChange(item)?.amount).toBe(100);
    expect(askingChange(item)?.amount).toBe(-200);
  });

  it("shows nothing for products without market data or not loaded", () => {
    expect(soldChange(row("a", "2026-12-01", { sold: 1000 }, null))).toBeNull();
    const loading: Row = { ...row("b", "2026-12-01", { sold: 1000 }, null), state: { status: "loading" } };
    expect(soldChange(loading)).toBeNull();
  });
});

describe("sorting", () => {
  const ids = (rows: Row[]) => rows.map((item) => item.item.id);
  const rows = [
    row("old-rise", "2026-10-01", { sold: 1000 }, { sold: 1500 }),
    row("new-fall", "2026-12-01", { sold: 1000 }, { sold: 900 }),
    row("no-data", "2026-12-10", { sold: 1000 }, null),
    row("mid-flat", "2026-11-01", { sold: 2000 }, { sold: 2000 }),
    row("no-start", "2026-11-15", { sold: null }, { sold: 3000 }),
  ];

  it("puts the newest saved first", () => {
    expect(ids(sortRows(rows, "newest"))).toEqual(["no-data", "new-fall", "no-start", "mid-flat", "old-rise"]);
  });

  it("puts the highest sold price first and missing data last", () => {
    expect(ids(sortRows(rows, "sold"))).toEqual(["no-start", "mid-flat", "old-rise", "new-fall", "no-data"]);
  });

  it("puts the biggest rise first and products without a change last", () => {
    expect(ids(sortRows(rows, "rise"))).toEqual(["old-rise", "mid-flat", "new-fall", "no-data", "no-start"]);
  });

  it("never ranks sold prices in different currencies against each other", () => {
    const mixed = [
      row("sek-low", "2026-12-01", {}, { sold: 500 }),
      row("eur", "2026-12-02", { currency: "EUR" }, { sold: 90, currency: "EUR" }),
      row("sek-high", "2026-12-03", {}, { sold: 900 }),
    ];
    expect(ids(sortRows(mixed, "sold"))).toEqual(["sek-high", "sek-low", "eur"]);
  });

  it("puts products whose rise can't be worked out last", () => {
    const mixed = [
      row("other-currency", "2026-12-03", { sold: 1000 }, { sold: 90, currency: "EUR" }),
      row("from-zero", "2026-12-02", { sold: 0 }, { sold: 500 }),
      row("fall", "2026-11-01", { sold: 1000 }, { sold: 800 }),
    ];
    expect(ids(sortRows(mixed, "rise"))).toEqual(["fall", "other-currency", "from-zero"]);
  });

  it("does not change the list it was given", () => {
    sortRows(rows, "sold");
    expect(ids(rows)[0]).toBe("old-rise");
  });
});

describe("comparison", () => {
  it("adds, removes and stops at four", () => {
    expect(toggleCompare([], "a")).toEqual(["a"]);
    expect(toggleCompare(["a", "b"], "a")).toEqual(["b"]);
    const full = ["a", "b", "c", "d"];
    expect(full).toHaveLength(MAX_COMPARE);
    expect(toggleCompare(full, "e")).toEqual(full);
    expect(toggleCompare(full, "c")).toEqual(["a", "b", "d"]);
  });
});

describe("size and condition", () => {
  const limited = (size: string | null, condition: "new" | "used" | null) => ({
    ...market,
    analysis: { ...market.analysis, size, condition },
  });

  it("keeps the limits of the latest prices when updating", () => {
    expect(limitsOf(null)).toEqual({ size: null, condition: null });
    expect(limitsOf(limited(null, null))).toEqual({ size: null, condition: null });
    expect(limitsOf(limited("42", "used"))).toEqual({ size: "42", condition: "used" });
  });

  it("says which items the prices cover", () => {
    expect(coverage({ size: null, condition: null })).toBe("All sizes and conditions");
    expect(coverage({ size: "42", condition: null })).toBe("Only size 42");
    expect(coverage({ size: null, condition: "new" })).toBe("Only new items");
    expect(coverage({ size: "M", condition: "used" })).toBe("Only size M, used");
  });
});

describe("updating all prices", () => {
  it("asks for one product at a time and moves on after a failure", async () => {
    let running = 0;
    let most = 0;
    const asked: string[] = [];
    const reports: Progress[] = [];
    const result = await runInOrder(
      ["a", "b", "c"],
      async (id) => {
        running += 1;
        most = Math.max(most, running);
        asked.push(id);
        await new Promise((resolve) => setTimeout(resolve, 1));
        running -= 1;
        if (id === "b") throw new Error("offline");
        return id !== "c";
      },
      (progress) => reports.push(progress),
    );
    expect(most).toBe(1);
    expect(asked).toEqual(["a", "b", "c"]);
    expect(result).toEqual({ total: 3, done: 3, failed: 2 });
    expect(reports.map((progress) => progress.done)).toEqual([0, 1, 2, 3]);
    expect(progressText(result)).toBe("Prices updated for 1 of 3 products. 2 could not be updated, see below.");
  });

  it("starts no further product once stopped", async () => {
    const asked: string[] = [];
    let stop = false;
    const result = await runInOrder(
      ["a", "b", "c"],
      async (id) => {
        asked.push(id);
        stop = true;
        return true;
      },
      () => {},
      () => stop,
    );
    expect(asked).toEqual(["a"]);
    expect(result.done).toBe(1);
  });

  it("describes the progress", () => {
    expect(progressText(null)).toBe("");
    expect(progressText({ total: 3, done: 1, failed: 0 })).toBe("Updating prices: product 2 of 3");
    expect(progressText({ total: 1, done: 1, failed: 0 })).toBe("Prices updated for the product.");
    expect(progressText({ total: 4, done: 4, failed: 0 })).toBe("Prices updated for all 4 products.");
  });
});
