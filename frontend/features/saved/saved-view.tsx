"use client";

import { useSaved } from "@/lib/storage";

/** PART 2. Replace this placeholder. See START-HERE.md and docs/parts/PART-2-SAVED.md. */
export function SavedView() {
  const { items } = useSaved();
  return (
    <div>
      <h1 className="text-4xl">Saved products</h1>
      <p className="mt-3 text-muted">This page is not built yet. Products saved in this browser: {items.length}.</p>
    </div>
  );
}
