import type { Metadata } from "next";
import { SavedView } from "@/features/saved/saved-view";

export const metadata: Metadata = { title: "Saved products" };

export default function SavedPage() {
  return <SavedView />;
}
