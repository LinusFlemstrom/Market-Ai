import type { Metadata } from "next";
import { ProductView } from "@/features/market/product-view";

export const metadata: Metadata = { title: "Market analysis" };

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ProductView key={id} id={id} />;
}
