"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "./button";
import { inputStyles } from "./field";

/** Opens the discover page with the typed words. */
export function SearchForm() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  return (
    <form
      role="search"
      className="flex gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (query.trim()) router.push(`/discover?q=${encodeURIComponent(query.trim())}`);
      }}
    >
      <input
        type="search"
        aria-label="Search for clothes and shoes"
        placeholder="Leather jacket under 1000 kr"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        className={inputStyles}
      />
      <Button type="submit" variant="secondary">
        <Search size={18} aria-hidden />
        Search
      </Button>
    </form>
  );
}
