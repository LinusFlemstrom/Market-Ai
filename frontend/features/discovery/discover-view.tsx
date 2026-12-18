"use client";

import { useSearchParams } from "next/navigation";

/** PART 1. Replace this placeholder. See START-HERE.md and docs/parts/PART-1-DISCOVER.md. */
export function DiscoverView() {
  const query = useSearchParams().get("q") ?? "";
  return (
    <div>
      <h1 className="text-4xl">Discover</h1>
      <p className="mt-3 text-muted">This page is not built yet.{query && ` You searched for “${query}”.`}</p>
    </div>
  );
}
