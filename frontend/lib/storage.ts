/** Recent scans, saved products and the currency live in this browser only. There are no accounts. */
import { useCallback, useSyncExternalStore } from "react";
import { z } from "zod";

const entry = z.object({ id: z.string(), title: z.string(), at: z.string() });
const saved = entry.extend({ currency: z.string(), soldThen: z.number().nullable(), askingThen: z.number().nullable() });

export type RecentProduct = z.infer<typeof entry>;
export type SavedProduct = z.infer<typeof saved>;

const listeners = new Set<() => void>();
const cache = new Map<string, { raw: string | null; value: unknown }>();

function read<T>(key: string, schema: z.ZodType<T>, fallback: T): T {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    // Storage can be blocked by the browser. The app works without it.
  }
  const known = cache.get(key);
  if (known && known.raw === raw) return known.value as T;
  let value = fallback;
  try {
    if (raw) value = schema.parse(JSON.parse(raw));
  } catch {
    value = fallback;
  }
  cache.set(key, { raw, value });
  return value;
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    return;
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function useStored<T>(key: string, schema: z.ZodType<T>, fallback: T): [T, (value: T) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => read(key, schema, fallback),
    () => fallback,
  );
  const set = useCallback((next: T) => write(key, next), [key]);
  return [value, set];
}

const NONE: never[] = [];
const recentList = z.array(entry);
const savedList = z.array(saved);
const currencySchema = z.string().regex(/^[A-Z]{3}$/);

export const useCurrency = () => useStored("tagr.currency", currencySchema, "SEK");
export const useInstallHidden = () => useStored("tagr.install-hidden", z.boolean(), false);

export function useRecent() {
  const [items] = useStored<RecentProduct[]>("tagr.recent", recentList, NONE);
  const add = useCallback((item: RecentProduct) => {
    const others = read("tagr.recent", recentList, []).filter((known) => known.id !== item.id);
    write("tagr.recent", [item, ...others].slice(0, 8));
  }, []);
  const rename = useCallback((id: string, title: string) => {
    const items = read("tagr.recent", recentList, []);
    if (items.some((item) => item.id === id && item.title !== title)) {
      write("tagr.recent", items.map((item) => item.id === id ? { ...item, title } : item));
    }
  }, []);
  const dismiss = useCallback((id: string) => {
    write("tagr.recent", read("tagr.recent", recentList, []).filter((item) => item.id !== id));
  }, []);
  return { items, add, rename, dismiss };
}

export function useSaved() {
  const [items] = useStored<SavedProduct[]>("tagr.saved", savedList, NONE);
  const save = useCallback((item: SavedProduct) => {
    const others = read("tagr.saved", savedList, []).filter((known) => known.id !== item.id);
    write("tagr.saved", [item, ...others]);
  }, []);
  const remove = useCallback((id: string) => {
    write("tagr.saved", read("tagr.saved", savedList, []).filter((known) => known.id !== id));
  }, []);
  return { items, save, remove };
}
