"use client";

import { Bookmark, Calculator, ChevronDown, CircleHelp, Compass, Globe2, ScanLine, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { useTestData } from "@/components/test-data";
import { cn } from "@/lib/cn";
import { CURRENCIES } from "@/lib/format";
import { useCurrency } from "@/lib/storage";

const LINKS = [
  { href: "/", label: "Scan", icon: ScanLine },
  { href: "/discover", label: "Discover", icon: Compass },
  { href: "/saved", label: "Saved", icon: Bookmark },
  { href: "/calculator", label: "Calculator", icon: Calculator },
];

function Help() {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        aria-label="How it works"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
        className="flex min-h-11 items-center gap-2 rounded-full px-2 text-sm font-medium hover:text-brand"
      >
        <CircleHelp size={20} aria-hidden />
        <span className="hidden xl:inline">How it works</span>
      </button>
      <dialog ref={dialog} aria-labelledby="guide-title" className="w-[min(90%,30rem)] rounded-3xl bg-white p-6 shadow-xl sm:p-8">
        <div className="flex items-center justify-between">
          <h2 id="guide-title" className="text-2xl">How TAGR works</h2>
          <button type="button" aria-label="Close guide" onClick={() => dialog.current?.close()} className="rounded-full bg-paper p-2.5 hover:bg-tint">
            <X size={20} aria-hidden />
          </button>
        </div>
        <ol className="mt-6 grid gap-5">
          {[
            ["Pick a photo", "Upload or drop a JPEG, PNG or WebP up to 10 MB, or use your camera. Fit the whole item in the frame and keep the label visible."],
            ["Check the match", "Confirm the brand and model. Use “Wrong item?” to correct the details and update the results."],
            ["Compare prices", "Orange marks asking prices. Blue shows completed sales. Open the listings to check condition and size."],
            ["Save your finds", "Save an item to follow its price and compare it with others in this browser."],
          ].map(([title, detail], index) => (
            <li key={title} className="flex gap-4">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-tint font-semibold text-brand">{index + 1}</span>
              <div>
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted">{detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </dialog>
    </>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const [currency, setCurrency] = useCurrency();
  const synthetic = useTestData();

  return (
    <header className="sticky top-0 z-20 border-b border-line/75 bg-white/95 backdrop-blur-md">
      <div className="shell flex flex-wrap items-center justify-between py-2 max-[365px]:w-[95%] min-[900px]:grid min-[900px]:min-h-20 min-[900px]:grid-cols-[1fr_auto_1fr]">
        <div className="flex items-center gap-1.5 sm:gap-3">
          <Link href="/" className="flex items-center gap-1.5 py-1 text-2xl font-black tracking-[-.055em] [font-stretch:118%] max-[365px]:text-lg sm:text-[1.7rem]">
            <img src="/icon.svg" width={36} height={36} alt="" className="size-8 max-[365px]:size-6 sm:size-9" />
            TAGR
          </Link>
          {synthetic && (
            <span role="status" title="No product, price or listing here is real." className="flex items-center gap-1.5 rounded-full bg-caution px-2 py-1 text-xs font-medium whitespace-nowrap text-[#855512]">
              <span className="size-1.5 rounded-full bg-[#e89b18] max-[365px]:hidden" />
              <span className="first-letter:uppercase"><span className="hidden min-[1120px]:inline">Synthetic </span>test data</span>
              <span className="sr-only">No product, price or listing here is real.</span>
            </span>
          )}
        </div>
        <nav aria-label="Main" className="order-last mt-1 flex w-full items-center justify-between gap-1 min-[900px]:order-none min-[900px]:mt-0 lg:gap-2">
          {LINKS.map(({ href, label, icon: Icon }) => {
            const current = href === "/" ? pathname === "/" || pathname.startsWith("/product") : pathname === href;
            return (
              <Link
                key={href}
                href={href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "flex min-h-11 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1 text-xs font-medium transition-colors md:flex-row md:gap-2 md:px-2 md:text-sm lg:px-4 lg:text-[15px]",
                  current ? "bg-tint font-semibold text-brand" : "text-muted hover:bg-paper hover:text-ink",
                )}
              >
                <Icon size={18} aria-hidden />
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="flex items-center justify-end gap-1 md:gap-3">
          <Help />
          <div className="relative flex items-center">
            <Globe2 size={17} aria-hidden className="pointer-events-none absolute left-3 hidden sm:block" />
            {/* Smaller text makes iPhones zoom in on the page when the menu is opened. */}
            <select
              aria-label="Currency"
              value={currency}
              onChange={(event) => setCurrency(event.target.value)}
              className="min-h-10 appearance-none rounded-xl border border-line bg-transparent pr-8 pl-3 text-base font-semibold transition-colors hover:cursor-pointer hover:border-brand sm:pl-9"
            >
              {CURRENCIES.map((code) => <option key={code}>{code}</option>)}
            </select>
            <ChevronDown size={16} aria-hidden className="pointer-events-none absolute right-2.5" />
          </div>
        </div>
      </div>
    </header>
  );
}
