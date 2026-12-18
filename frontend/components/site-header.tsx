"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { HealthResponse } from "@contracts/api";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { CURRENCIES } from "@/lib/format";
import { useCurrency } from "@/lib/storage";

const LINKS = [
  { href: "/", label: "Scan" },
  { href: "/discover", label: "Discover" },
  { href: "/saved", label: "Saved" },
  { href: "/calculator", label: "Calculator" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [currency, setCurrency] = useCurrency();
  const [health, setHealth] = useState<HealthResponse | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    // Pages report their own errors, so a failed health check needs no message here.
    api.health(controller.signal).then(setHealth, () => undefined);
    return () => controller.abort();
  }, []);

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-surface">
      {health?.synthetic_data && (
        <p role="status" className="bg-caution px-4 py-1.5 text-center text-sm font-medium">
          Synthetic test data. No product, price or listing here is real.
        </p>
      )}
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 px-4 sm:px-6">
        <Link href="/" className="py-3 text-xl font-extrabold [font-stretch:125%]">
          TAGR
        </Link>
        <nav aria-label="Main" className="order-last -mx-2 flex w-full overflow-x-auto sm:order-none sm:w-auto">
          {LINKS.map(({ href, label }) => {
            const current = href === "/" ? pathname === "/" || pathname.startsWith("/product") : pathname === href;
            return (
              <Link
                key={href}
                href={href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "border-b-2 border-transparent px-2 py-3 text-muted hover:text-ink sm:px-3",
                  current && "border-ink font-medium text-ink",
                )}
              >
                {label}
              </Link>
            );
          })}
        </nav>
        <select
          aria-label="Currency"
          value={currency}
          onChange={(event) => setCurrency(event.target.value)}
          className="ml-auto min-h-11 rounded-md bg-transparent px-2 text-muted hover:text-ink"
        >
          {CURRENCIES.map((code) => (
            <option key={code}>{code}</option>
          ))}
        </select>
      </div>
    </header>
  );
}
