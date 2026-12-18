import { Categories } from "@/features/dashboard/categories";
import { RecentProducts } from "@/features/dashboard/recent-products";
import { InstallCard } from "@/features/install/install-card";
import { Scanner } from "@/features/scanner/scanner";

export default function HomePage() {
  return (
    <div className="home min-h-screen bg-white">
      <Scanner />
      <div className="shell grid gap-12 pt-9 pb-16 md:pt-11">
        <InstallCard />
        <Categories />
        <RecentProducts />
      </div>
    </div>
  );
}
