import { ArrowRight, ArrowUpRight } from "lucide-react";
import Link from "next/link";

// The artwork is a single 3 × 2 contact sheet, positioned by column and row.
const CATEGORIES = [
  { name: "Sneakers", position: "0% 0%", color: "#edf3ff" },
  { name: "Jackets", position: "50% 0%", color: "#eff1f6" },
  { name: "Bags", position: "100% 0%", color: "#fbf1e8" },
  { name: "Jeans", position: "0% 100%", color: "#eaf4fb" },
  { name: "Hoodies", position: "50% 100%", color: "#f4efff" },
  { name: "Watches", position: "100% 100%", color: "#edf5f3" },
];

export function Categories() {
  return (
    <section aria-labelledby="categories">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <h2 id="categories" className="text-[clamp(1.05rem,5.75vw,1.4rem)] sm:text-[1.75rem]">Browse by category</h2>
        <Link href="/discover" className="group flex min-h-10 items-center gap-1.5 text-sm font-semibold text-brand hover:text-brand-dark sm:text-base">
          Discover all <ArrowRight size={17} className="transition-transform group-hover:translate-x-1" aria-hidden />
        </Link>
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 lg:gap-4">
        {CATEGORIES.map(({ name, color, position }) => (
          <li key={name}>
            <Link
              href={`/discover?type=${name}`}
              className="group flex flex-col items-center gap-2 overflow-hidden rounded-[1.25rem] p-4 transition-shadow hover:shadow-lg"
              style={{ backgroundColor: color }}
            >
              <div
                aria-hidden
                className="aspect-square w-4/5 max-w-36 bg-size-[300%_200%] bg-no-repeat mix-blend-multiply transition-transform duration-300 group-hover:-rotate-3 group-hover:scale-110 group-focus-visible:scale-110"
                style={{ backgroundImage: "url(/categories.webp)", backgroundPosition: position }}
              />
              <span className="flex w-full items-center justify-between gap-1 font-semibold tracking-tight group-hover:text-brand">
                {name}
                <ArrowUpRight size={17} aria-hidden className="text-muted transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
