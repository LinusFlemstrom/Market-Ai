"use client";

import Link from "next/link";
import { shortDate } from "@/lib/format";
import { useRecent } from "@/lib/storage";

export function RecentProducts() {
  const { items } = useRecent();
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="recent">
      <h2 id="recent">Your recent scans</h2>
      <ul className="mt-4 grid gap-x-8 sm:grid-cols-2">
        {items.map((item) => (
          <li key={item.id} className="border-t border-line">
            <Link
              href={`/product/${item.id}`}
              className="flex items-baseline justify-between gap-4 py-3 underline-offset-4 hover:underline"
            >
              <span className="min-w-0 truncate font-medium">{item.title}</span>
              <span className="shrink-0 text-sm text-muted">{shortDate(item.at)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
