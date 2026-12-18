import { useSyncExternalStore } from "react";

/** Chrome, Edge and Samsung Internet send this when the site can be installed. */
interface InstallPrompt extends Event {
  prompt(): Promise<unknown>;
}

/** "button": the browser can install TAGR now. "manual": the user does it in the browser's share menu. */
export type InstallWay = "button" | "manual" | null;

let prompt: InstallPrompt | null = null;
const listeners = new Set<() => void>();

function update(next: InstallPrompt | null) {
  prompt = next;
  listeners.forEach((listener) => listener());
}

// The browser may send the event before any component is ready, so it is caught as soon as this file loads.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    update(event as InstallPrompt);
  });
  window.addEventListener("appinstalled", () => update(null));
}

interface Device {
  userAgent: string;
  maxTouchPoints: number;
  installed: boolean;
  canPrompt: boolean;
}

export function installWay({ userAgent, maxTouchPoints, installed, canPrompt }: Device): InstallWay {
  if (installed) return null;
  if (canPrompt) return "button";
  // iPads call themselves Macs, but no Mac has a touch screen.
  const apple = /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  return apple ? "manual" : null;
}

function currentWay(): InstallWay {
  const installed =
    matchMedia("(display-mode: standalone)").matches || ("standalone" in navigator && navigator.standalone === true);
  return installWay({
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints,
    installed,
    canPrompt: prompt !== null,
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export const useInstallWay = () => useSyncExternalStore(subscribe, currentWay, () => null);

/** Opens the browser's own question. It can be asked once, and the browser sends a new event if it may be asked again. */
export async function install() {
  const current = prompt;
  if (!current) return;
  update(null);
  await current.prompt();
}
