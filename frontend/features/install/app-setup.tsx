"use client";

import { useEffect } from "react";
import "./install-state";

/** On every page, so an offer to install is caught wherever the visit starts. */
export function AppSetup() {
  useEffect(() => {
    // Browsers only have this on https and localhost. Without it, only the offline page is missing.
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch((error) => console.warn("No offline page", error));
  }, []);
  return null;
}
