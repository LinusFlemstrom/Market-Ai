"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api } from "@/lib/api";

const TestData = createContext(false);

export function TestDataProvider({ children }: { children: ReactNode }) {
  const [synthetic, setSynthetic] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    api.health(controller.signal).then((health) => setSynthetic(health.synthetic_data), () => undefined);
    return () => controller.abort();
  }, []);

  return <TestData.Provider value={synthetic}>{children}</TestData.Provider>;
}

export function useTestData() {
  return useContext(TestData);
}
