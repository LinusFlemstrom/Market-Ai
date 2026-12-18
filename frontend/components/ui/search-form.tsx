"use client";

import { ArrowRight, Search } from "lucide-react";
import { useRouter } from "next/navigation";

export function SearchForm() {
  const router = useRouter();
  return (
    <form
      role="search"
      className="flex h-[3.375rem] items-center gap-3 rounded-2xl border border-[#d6e0f0] bg-white py-1.5 pr-2 pl-4 shadow-[0_3px_10px_#193e7908] transition focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/10"
      onSubmit={(event) => {
        event.preventDefault();
        const query = String(new FormData(event.currentTarget).get("q") ?? "").trim();
        router.push(query ? `/discover?q=${encodeURIComponent(query)}` : "/discover");
      }}
    >
      <Search size={20} className="shrink-0 text-muted" aria-hidden />
      <input
        type="search"
        name="q"
        maxLength={200}
        aria-label="Search for clothes and shoes"
        placeholder="Search brand or item"
        className="h-full min-w-0 flex-1 placeholder:text-muted focus:outline-none"
      />
      <button type="submit" className="grid size-10 shrink-0 place-items-center rounded-xl bg-paper transition hover:bg-brand hover:text-white" aria-label="Search">
        <ArrowRight size={20} aria-hidden />
      </button>
    </form>
  );
}
