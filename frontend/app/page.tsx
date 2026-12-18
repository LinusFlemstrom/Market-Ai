import { SearchForm } from "@/components/ui/search-form";
import { RecentProducts } from "@/features/dashboard/recent-products";
import { Scanner } from "@/features/scanner/scanner";

export default function HomePage() {
  return (
    <div className="grid grid-cols-1 gap-12">
      {/* On a phone the scanner comes before the search, because the item is usually in the other hand. */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[2fr_3fr] lg:grid-rows-2 lg:gap-x-12">
        <div className="lg:self-end">
          <h1 className="text-4xl sm:text-5xl">One photo. The entire market.</h1>
          <p className="mt-4 max-w-md text-lg text-muted">
            Show TAGR a garment or a pair of shoes. It finds the model, what sellers ask and what buyers have
            actually paid.
          </p>
        </div>
        <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <Scanner />
        </div>
        <div className="max-w-md">
          <p className="mb-2 font-medium">No item in front of you?</p>
          <SearchForm />
        </div>
      </div>
      <RecentProducts />
    </div>
  );
}
