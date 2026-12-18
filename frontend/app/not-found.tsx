import Link from "next/link";
import { buttonStyles } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div>
      <h1 className="text-4xl">This page does not exist</h1>
      <p className="mt-3 mb-6 text-muted">The link may be old or mistyped.</p>
      <Link href="/" className={buttonStyles()}>
        Scan an item
      </Link>
    </div>
  );
}
