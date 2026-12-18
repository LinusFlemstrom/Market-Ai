"use client";

import { Share, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useInstallHidden } from "@/lib/storage";
import { install, useInstallWay } from "./install-state";

/** Only shown where TAGR can really be installed, and not inside the installed app. */
export function InstallCard() {
  const way = useInstallWay();
  const [hidden, setHidden] = useInstallHidden();
  if (!way || hidden) return null;
  return (
    <section aria-labelledby="install" className="relative flex items-center gap-4 rounded-2xl border border-line bg-tint p-4 pr-12 sm:p-5 sm:pr-14">
      <img src="/icons/icon-192.png" width={56} height={56} alt="" className="size-14 shrink-0 rounded-2xl shadow-card" />
      <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h2 id="install" className="text-lg">Use TAGR as an app</h2>
          {way === "button" ? (
            <p className="text-sm text-muted">Put it on your home screen and open it like any other app.</p>
          ) : (
            <p className="text-sm text-muted">
              Open your browser’s <Share size={16} role="img" aria-label="Share" className="inline -translate-y-0.5 text-brand" />{" "}
              <strong className="font-semibold text-ink">Share</strong> menu, then choose{" "}
              <strong className="font-semibold text-ink">Add to Home Screen</strong>.
            </p>
          )}
        </div>
        {way === "button" && <Button onClick={() => void install()}>Install</Button>}
      </div>
      <button type="button" aria-label="Hide this tip" onClick={() => setHidden(true)}
        className="absolute top-1 right-1 rounded-full p-3 text-muted hover:bg-white hover:text-brand">
        <X size={16} aria-hidden />
      </button>
    </section>
  );
}
