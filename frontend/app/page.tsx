import { SearchForm } from "@/components/ui/search-form";
import { RecentProducts } from "@/features/dashboard/recent-products";
import { Scanner } from "@/features/scanner/scanner";

export default function HomePage() {
  return (
    <div className="grid grid-cols-1 gap-12">
      <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-[2fr_3fr] lg:gap-12">
        <div>
          <h1 className="text-4xl sm:text-5xl">One photo. The entire market.</h1>
          <p className="mt-4 max-w-md text-lg text-muted">
            Show TAGR a garment or a pair of shoes. It finds the model, what sellers ask and what buyers have
            actually paid.
          </p>
          <div className="mt-8 max-w-md">
            <p className="mb-2 font-medium">No item in front of you?</p>
            <SearchForm />
          </div>
        </div>
        <Scanner />
      </div>
      <RecentProducts />
    </div>
  );
}
