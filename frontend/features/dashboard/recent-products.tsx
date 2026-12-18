"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { ItemPhoto } from "@/components/ui/item-photo";
import { api } from "@/lib/api";
import { shortDate } from "@/lib/format";
import { useRecent } from "@/lib/storage";

export function RecentProducts() {
  const { items, dismiss } = useRecent();
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="recent">
      <h2 id="recent" className="text-[1.4rem] sm:text-[1.75rem]">Your recent scans</h2>
      <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <li key={item.id} className="relative">
            <Link
              href={`/product/${encodeURIComponent(item.id)}`}
              className="group flex items-center gap-4 rounded-2xl border border-line p-3 pr-12 transition hover:border-brand hover:shadow-card"
            >
              <ItemPhoto src={api.scanPhotoUrl(item.id)} alt="" className="size-20" />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 font-semibold break-words group-hover:text-brand">{item.title}</span>
                <span className="text-sm text-muted">{shortDate(item.at)}</span>
              </span>
            </Link>
            <button type="button" aria-label={`Hide ${item.title} from recent scans`} onClick={() => dismiss(item.id)}
              className="absolute top-1 right-1 rounded-full p-3 text-muted hover:bg-tint hover:text-brand">
              <X size={16} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
